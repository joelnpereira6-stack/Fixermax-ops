-- WhatsApp offers: saved posters + messages, who was sent what, and a "don't message" switch.
-- Sending is done by staff in WhatsApp itself. A send row means the chat was opened with the offer ready.

create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 80),
  message text not null default '' check (length(message) <= 2000),
  poster_path text,
  created_by uuid default auth.uid() references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (poster_path is not null or length(trim(message)) > 0)
);

create table if not exists public.offer_sends (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.offers(id) on delete cascade,
  lead_id uuid not null references public.leads(id) on delete cascade,
  phone text not null,
  by_user uuid references public.profiles(id),
  at timestamptz not null default now(),
  unique (offer_id, phone)
);
create index if not exists offer_sends_lead on public.offer_sends(lead_id, at desc);
create index if not exists offer_sends_phone on public.offer_sends(phone);

alter table public.leads add column if not exists no_marketing boolean not null default false;
alter table public.leads add column if not exists last_offer_at timestamptz;
alter table public.leads add column if not exists last_offer_title text;

alter table public.offers enable row level security;
alter table public.offer_sends enable row level security;
revoke all on public.offers, public.offer_sends from anon, authenticated;
grant select, insert, update on public.offers to authenticated;
grant select on public.offer_sends to authenticated;

drop policy if exists offers_select on public.offers;
create policy offers_select on public.offers for select to authenticated using (
  public.can_work_leads() and (deleted_at is null or public.is_admin()));
drop policy if exists offers_insert on public.offers;
create policy offers_insert on public.offers for insert to authenticated with check (
  public.has_section('leads') and created_by = auth.uid() and deleted_at is null);
drop policy if exists offers_update on public.offers;
create policy offers_update on public.offers for update to authenticated
  using (public.has_section('leads') and deleted_at is null)
  with check (public.has_section('leads') and (deleted_at is null or public.is_admin()));
drop policy if exists offer_sends_select on public.offer_sends;
create policy offer_sends_select on public.offer_sends for select to authenticated using (public.can_work_leads());

drop trigger if exists offers_touch on public.offers;
create trigger offers_touch before update on public.offers for each row execute function public.touch_updated_at();
drop trigger if exists offers_activity on public.offers;
create trigger offers_activity after insert or update or delete on public.offers for each row execute function public.log_activity();

-- "Don't message" belongs to the phone number: a new lead (upload, Meta, by hand) with that number starts switched on.
create or replace function public.leads_keep_no_marketing() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not new.no_marketing and exists (
    select 1 from public.leads l
     where l.no_marketing and l.id <> new.id and public.norm_phone(l.phone) = public.norm_phone(new.phone)) then
    new.no_marketing := true;
  end if;
  return new;
end $$;
revoke all on function public.leads_keep_no_marketing() from public, anon, authenticated;
drop trigger if exists leads_keep_no_marketing on public.leads;
create trigger leads_keep_no_marketing before insert or update of phone on public.leads
  for each row execute function public.leads_keep_no_marketing();

create or replace function public.set_no_marketing(p_lead uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
declare ph text;
begin
  if not public.can_work_leads() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select public.norm_phone(phone) into ph from public.leads where id = p_lead and deleted_at is null;
  if not found then raise exception 'Lead not found'; end if;
  update public.leads set no_marketing = coalesce(p_on, false)
   where (id = p_lead or public.norm_phone(phone) = ph) and no_marketing is distinct from coalesce(p_on, false);
end $$;
revoke all on function public.set_no_marketing(uuid, boolean) from public, anon;
grant execute on function public.set_no_marketing(uuid, boolean) to authenticated;

-- Called just before WhatsApp opens. Returns {already: true} when this number got the offer before (unless p_again).
create or replace function public.mark_offer_sent(p_offer uuid, p_lead uuid, p_again boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  l public.leads;
  o public.offers;
  ph text;
  sid uuid;
begin
  if not public.can_work_leads() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into l from public.leads where id = p_lead and deleted_at is null;
  if l.id is null then raise exception 'Lead not found'; end if;
  if l.no_marketing then raise exception 'This customer asked not to get offers'; end if;
  select * into o from public.offers where id = p_offer and deleted_at is null;
  if o.id is null then raise exception 'This offer was removed'; end if;
  ph := coalesce(public.norm_phone(l.phone), l.phone);
  insert into public.offer_sends(offer_id, lead_id, phone, by_user) values (o.id, l.id, ph, auth.uid())
    on conflict (offer_id, phone) do nothing returning id into sid;
  if sid is null then
    if not coalesce(p_again, false) then return jsonb_build_object('already', true); end if;
    update public.offer_sends set at = now(), by_user = auth.uid(), lead_id = l.id where offer_id = o.id and phone = ph;
  end if;
  update public.leads set last_offer_at = now(), last_offer_title = o.title where id = l.id;
  return jsonb_build_object('already', false);
end $$;
revoke all on function public.mark_offer_sent(uuid, uuid, boolean) from public, anon;
grant execute on function public.mark_offer_sent(uuid, uuid, boolean) to authenticated;

-- "Not sent": the chat opened but Send was not pressed. Your own sends, or any for the office.
create or replace function public.unmark_offer_sent(p_offer uuid, p_lead uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  last_at timestamptz;
  last_title text;
begin
  if not public.can_work_leads() then raise exception 'Not allowed' using errcode = '42501'; end if;
  delete from public.offer_sends where offer_id = p_offer and lead_id = p_lead
    and (by_user = auth.uid() or public.has_section('leads'));
  if not found then return; end if;
  select s.at, o.title into last_at, last_title from public.offer_sends s join public.offers o on o.id = s.offer_id
   where s.lead_id = p_lead order by s.at desc limit 1;
  update public.leads set last_offer_at = last_at, last_offer_title = last_title where id = p_lead;
end $$;
revoke all on function public.unmark_offer_sent(uuid, uuid) from public, anon;
grant execute on function public.unmark_offer_sent(uuid, uuid) to authenticated;

-- Main admin only. Hidden from every list; the send history stays.
create or replace function public.remove_offer(p_offer uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only the main admin can delete' using errcode = '42501'; end if;
  update public.offers set deleted_at = now() where id = p_offer and deleted_at is null;
end $$;
revoke all on function public.remove_offer(uuid) from public, anon;
grant execute on function public.remove_offer(uuid) to authenticated;

-- History for one lead, by phone number, including offers deleted since.
create or replace function public.lead_offers(p_lead uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.can_work_leads() then coalesce((
    select jsonb_agg(jsonb_build_object('offer_id', s.offer_id, 'title', o.title, 'at', s.at, 'by_user', s.by_user) order by s.at desc)
      from public.leads l
      join public.offer_sends s on s.phone = coalesce(public.norm_phone(l.phone), l.phone)
      join public.offers o on o.id = s.offer_id
     where l.id = p_lead and l.deleted_at is null), '[]'::jsonb) else '[]'::jsonb end
$$;
revoke all on function public.lead_offers(uuid) from public, anon;
grant execute on function public.lead_offers(uuid) to authenticated;

-- Posters: private bucket, readable by people who work leads (unlike job photos, which stay restricted).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute $q$insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
                values ('posters', 'posters', false, 5242880, array['image/jpeg','image/png'])
                on conflict (id) do nothing$q$;
    execute 'drop policy if exists posters_upload on storage.objects';
    execute $q$create policy posters_upload on storage.objects for insert to authenticated
                with check (bucket_id = 'posters' and public.has_section('leads'))$q$;
    execute 'drop policy if exists posters_read on storage.objects';
    execute $q$create policy posters_read on storage.objects for select to authenticated
                using (bucket_id = 'posters' and public.can_work_leads())$q$;
  end if;
end $$;
