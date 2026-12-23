-- Fixermax Ops: leads from Meta (Facebook/Instagram) lead ads, rotated between telecallers,
-- plus phone registration for push notifications.

-- ============ leads keep their real arrival time and Meta details ============
alter table public.leads add column received_at timestamptz not null default now();
update public.leads set received_at = created_at;
alter table public.leads add column meta_lead_id text unique;
alter table public.leads add column meta_form text;
alter table public.leads add column meta_ad text;
alter table public.leads add column meta_campaign text;
create index leads_received_idx on public.leads (received_at desc);

-- ============ round-robin between active telecallers ============
create table public.lead_rotation (id integer primary key default 1 check (id = 1), last_telecaller uuid);
insert into public.lead_rotation (id) values (1);
alter table public.lead_rotation enable row level security;
revoke all on public.lead_rotation from public, anon, authenticated;

create or replace function public.next_telecaller() returns uuid
language plpgsql security definer set search_path = public as $$
declare
  last_id uuid;
  last_created timestamptz;
  pick uuid;
begin
  select last_telecaller into last_id from public.lead_rotation where id = 1 for update;
  select created_at into last_created from public.profiles where id = last_id;
  -- the next active telecaller after the last one (by when they were added), wrapping round to the first
  select p.id into pick from public.profiles p
   where p.role = 'telecaller' and p.active and p.deleted_at is null
     and last_created is not null and (p.created_at, p.id) > (last_created, last_id)
   order by p.created_at, p.id limit 1;
  if pick is null then
    select p.id into pick from public.profiles p
     where p.role = 'telecaller' and p.active and p.deleted_at is null
     order by p.created_at, p.id limit 1;
  end if;
  update public.lead_rotation set last_telecaller = coalesce(pick, last_telecaller) where id = 1;
  return pick;
end $$;
revoke all on function public.next_telecaller() from public, anon, authenticated;

-- ============ one Meta lead in ============
-- p: {meta_lead_id, created_time, form_name, ad_name, campaign_name, fields: {question: answer}}
-- Returns {id, telecaller_id, name, area, duplicate}. Server only (service key).
create or replace function public.ingest_meta_lead(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  f jsonb := coalesce(p -> 'fields', '{}'::jsonb);
  mid text := nullif(trim(p ->> 'meta_lead_id'), '');
  at timestamptz := coalesce(nullif(p ->> 'created_time', '')::timestamptz, now());
  nm text;
  ph text;
  ph_raw text;
  v_area text;
  v_email text;
  v_addr text;
  extra text;
  existing public.leads;
  l public.leads;
  who uuid;
  known constant text[] := array['full_name','first_name','last_name','phone_number','phone','mobile_number','email','city','street_address','post_code','zip_code','state','country'];
begin
  if mid is not null then
    select * into existing from public.leads where meta_lead_id = mid;
    if existing.id is not null then
      return jsonb_build_object('id', existing.id, 'telecaller_id', existing.telecaller_id, 'name', existing.name, 'area', existing.area, 'duplicate', true);
    end if;
  end if;

  nm := coalesce(nullif(trim(f ->> 'full_name'), ''), nullif(trim(concat_ws(' ', f ->> 'first_name', f ->> 'last_name')), ''), 'Meta lead');
  ph_raw := coalesce(f ->> 'phone_number', f ->> 'phone', f ->> 'mobile_number', '');
  ph := public.norm_phone(ph_raw);
  v_area := nullif(trim(coalesce(f ->> 'city', '')), '');
  v_email := nullif(lower(trim(coalesce(f ->> 'email', ''))), '');
  v_addr := nullif(trim(concat_ws(', ', nullif(f ->> 'street_address', ''), nullif(f ->> 'post_code', ''), nullif(f ->> 'zip_code', ''))), '');
  -- answers to the form's own questions, as readable lines
  select string_agg(initcap(left(replace(trim(trailing '?' from k), '_', ' '), 1)) || substr(replace(k, '_', ' '), 2) || ': ' || (f ->> k), E'\n' order by k)
    into extra
    from jsonb_object_keys(f) k
   where not (k = any (known)) and nullif(trim(f ->> k), '') is not null;

  -- same person, lead still open: add a note instead of a second lead
  if ph is not null then
    select * into existing from public.leads
     where public.norm_phone(phone) = ph and status in ('new', 'follow_up') and deleted_at is null
     order by received_at desc limit 1;
    if existing.id is not null then
      update public.leads
         set notes = concat_ws(E'\n', nullif(notes, ''), 'Filled the Meta form again on ' || to_char(at at time zone 'Asia/Kolkata', 'DD/MM/YYYY HH12:MI AM')
                     || coalesce(' (' || nullif(p ->> 'form_name', '') || ')', ''))
       where id = existing.id;
      return jsonb_build_object('id', existing.id, 'telecaller_id', existing.telecaller_id, 'name', existing.name, 'area', existing.area, 'duplicate', true);
    end if;
  end if;

  who := public.next_telecaller();
  insert into public.leads(name, phone, area, source, notes, telecaller_id, received_at, meta_lead_id, meta_form, meta_ad, meta_campaign)
  values (nm, coalesce(ph, nullif(trim(ph_raw), ''), 'No phone'), v_area,
          'Meta' || coalesce(' · ' || nullif(p ->> 'form_name', ''), ''), extra, who, at, mid,
          nullif(p ->> 'form_name', ''), nullif(p ->> 'ad_name', ''), nullif(p ->> 'campaign_name', ''))
  returning * into l;
  if l.customer_id is not null then
    update public.customers set
      email = coalesce(customers.email, v_email),
      area = coalesce(customers.area, v_area),
      address = coalesce(customers.address, v_addr),
      source = coalesce(customers.source, 'Meta ads'),
      updated_at = now()
    where id = l.customer_id;
  end if;
  return jsonb_build_object('id', l.id, 'telecaller_id', l.telecaller_id, 'name', l.name, 'area', l.area, 'duplicate', false);
end $$;
revoke all on function public.ingest_meta_lead(jsonb) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.ingest_meta_lead(jsonb) to service_role;
  end if;
end $$;

-- ============ phones that receive notifications ============
create table public.push_tokens (
  token text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  platform text not null default 'android',
  updated_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
grant select, delete on public.push_tokens to authenticated;
revoke all on public.push_tokens from anon;
create policy push_tokens_select on public.push_tokens for select to authenticated using (user_id = auth.uid());
create policy push_tokens_delete on public.push_tokens for delete to authenticated using (user_id = auth.uid());

-- A phone's token belongs to whoever signed in on it last.
create or replace function public.register_push_token(p_token text, p_platform text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_active() then raise exception 'Your account is disabled' using errcode = '42501'; end if;
  if length(coalesce(p_token, '')) < 10 or length(p_token) > 4096 then raise exception 'Bad token'; end if;
  insert into public.push_tokens(token, user_id, platform, updated_at)
  values (p_token, auth.uid(), coalesce(nullif(p_platform, ''), 'android'), now())
  on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, updated_at = now();
end $$;
revoke all on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;
