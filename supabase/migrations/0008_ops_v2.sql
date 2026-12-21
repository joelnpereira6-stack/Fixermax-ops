-- Fixermax Ops v2: customer profiles, expenses, cash at check-out, route points,
-- technician contact visible for 24 hours only, app versions for in-app updates.

-- ============ customer profiles ============
create or replace function public.norm_phone(p text) returns text
language sql immutable set search_path = public as $$
  select nullif(right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 10), '')
$$;

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text unique,
  alt_phone text,
  email text,
  address text,
  area text,
  map_url text,
  ac_units text,
  first_service_on date,
  first_service_amount_paise integer check (first_service_amount_paise >= 0),
  source text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

alter table public.leads add column customer_id uuid references public.customers(id);
alter table public.jobs add column customer_id uuid references public.customers(id);
alter table public.jobs add column closed_at timestamptz;
alter table public.documents add column customer_id uuid references public.customers(id);
create index leads_customer_idx on public.leads (customer_id);
create index jobs_customer_idx on public.jobs (customer_id);
create index documents_customer_idx on public.documents (customer_id);

-- Find the customer with this phone number, or create one. Fills missing address/map from new info.
create or replace function public.customer_for(p_name text, p_phone text, p_address text default null, p_map text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  ph text := public.norm_phone(p_phone);
  cid uuid;
begin
  if ph is null then return null; end if;
  select id into cid from public.customers where phone = ph;
  if cid is null then
    insert into public.customers(name, phone, address, map_url)
    values (coalesce(nullif(trim(p_name), ''), 'Customer'), ph, nullif(trim(p_address), ''), nullif(trim(p_map), ''))
    on conflict (phone) do update set phone = excluded.phone
    returning id into cid;
  elsif p_address is not null or p_map is not null then
    update public.customers
       set address = coalesce(address, nullif(trim(p_address), '')),
           map_url = coalesce(map_url, nullif(trim(p_map), ''))
     where id = cid and (address is null or map_url is null);
  end if;
  return cid;
end $$;
revoke all on function public.customer_for(text, text, text, text) from public, anon, authenticated;

create or replace function public.leads_link_customer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.customer_id := coalesce(new.customer_id, public.customer_for(new.name, new.phone));
  return new;
end $$;
create trigger leads_link_customer before insert on public.leads for each row execute function public.leads_link_customer();

create or replace function public.jobs_link_customer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.customer_id := coalesce(new.customer_id, public.customer_for(new.customer_name, new.customer_phone, new.address, new.map_url));
  return new;
end $$;
create trigger jobs_link_customer before insert on public.jobs for each row execute function public.jobs_link_customer();

create or replace function public.documents_link_customer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.customer_id is null and new.job_id is not null then
    select customer_id into new.customer_id from public.jobs where id = new.job_id;
  end if;
  new.customer_id := coalesce(new.customer_id, public.customer_for(new.customer_name, new.customer_phone, new.customer_address));
  return new;
end $$;
create trigger documents_link_customer before insert on public.documents for each row execute function public.documents_link_customer();
revoke execute on function public.leads_link_customer() from public, anon, authenticated;
revoke execute on function public.jobs_link_customer() from public, anon, authenticated;
revoke execute on function public.documents_link_customer() from public, anon, authenticated;

-- Link anything that already exists.
update public.leads set customer_id = public.customer_for(name, phone) where customer_id is null;
update public.jobs set customer_id = public.customer_for(customer_name, customer_phone, address, map_url) where customer_id is null;
update public.documents d set customer_id = coalesce((select customer_id from public.jobs j where j.id = d.job_id),
  public.customer_for(d.customer_name, d.customer_phone, d.customer_address)) where customer_id is null;

create or replace function public.can_see_customer(p_customer uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_active() and public.app_role() <> 'technician' and (
    public.has_section('leads') or public.has_section('jobs') or public.has_section('bills') or public.has_section('quotations')
    or (public.app_role() = 'telecaller' and exists (
      select 1 from public.leads l where l.customer_id = p_customer and l.telecaller_id = auth.uid() and l.deleted_at is null)))
$$;

-- Save customer details (all optional). Telecallers may edit customers of their own leads.
create or replace function public.update_customer(p_customer uuid, p_fields jsonb) returns public.customers
language plpgsql security definer set search_path = public as $$
declare
  c public.customers;
  f jsonb := coalesce(p_fields, '{}'::jsonb);
begin
  if not (public.has_section('leads') or public.has_section('jobs')
          or (public.app_role() = 'telecaller' and public.can_see_customer(p_customer))) then
    raise exception 'You can only edit your own customers' using errcode = '42501';
  end if;
  update public.customers set
    name = case when nullif(trim(f ->> 'name'), '') is not null then trim(f ->> 'name') else name end,
    alt_phone = case when f ? 'alt_phone' then nullif(trim(f ->> 'alt_phone'), '') else alt_phone end,
    email = case when f ? 'email' then nullif(lower(trim(f ->> 'email')), '') else email end,
    address = case when f ? 'address' then nullif(trim(f ->> 'address'), '') else address end,
    area = case when f ? 'area' then nullif(trim(f ->> 'area'), '') else area end,
    map_url = case when f ? 'map_url' then nullif(trim(f ->> 'map_url'), '') else map_url end,
    ac_units = case when f ? 'ac_units' then nullif(trim(f ->> 'ac_units'), '') else ac_units end,
    first_service_on = case when f ? 'first_service_on' then nullif(f ->> 'first_service_on', '')::date else first_service_on end,
    first_service_amount_paise = case when f ? 'first_service_amount_paise' then nullif(f ->> 'first_service_amount_paise', '')::integer else first_service_amount_paise end,
    source = case when f ? 'source' then nullif(trim(f ->> 'source'), '') else source end,
    notes = case when f ? 'notes' then nullif(trim(f ->> 'notes'), '') else notes end,
    updated_at = now()
  where id = p_customer and deleted_at is null
  returning * into c;
  if c.id is null then raise exception 'Customer not found'; end if;
  if f ? 'area' then
    update public.leads set area = c.area where customer_id = c.id and deleted_at is null;
  end if;
  return c;
end $$;

-- Everything about one customer, for the profile screen.
create or replace function public.customer_report(p_customer uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.can_see_customer(p_customer) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'customer', to_jsonb(c),
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', j.id, 'job_no', j.job_no, 'status', j.status, 'job_type', j.job_type,
        'scheduled_at', j.scheduled_at, 'created_at', j.created_at, 'address', j.address, 'map_url', j.map_url,
        'ac_brand', j.ac_brand, 'ac_type', j.ac_type, 'ac_tonnage', j.ac_tonnage,
        'work_done', j.work_done, 'work_notes', j.work_notes, 'parts_used', j.parts_used,
        'technician', (select p.full_name from public.profiles p where p.id = j.technician_id),
        'reached', (select jsonb_build_object('at', e.at, 'lat', e.lat, 'lng', e.lng) from public.job_events e where e.job_id = j.id and e.status = 'reached_site'),
        'completed_at', (select e.at from public.job_events e where e.job_id = j.id and e.status = 'completed'),
        'photos', coalesce((select jsonb_agg(jsonb_build_object('path', ph.path, 'step', ph.step, 'at', ph.at) order by ph.at)
                            from public.photos ph where ph.owner_table = 'jobs' and ph.owner_id = j.id), '[]'::jsonb)
      ) order by coalesce(j.scheduled_at, j.created_at) desc)
      from public.jobs j where j.customer_id = c.id and j.deleted_at is null), '[]'::jsonb),
    'bills', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'number', d.number, 'doc_date', d.doc_date, 'total_paise', d.total_paise,
                                          'payment_status', d.payment_status) order by d.doc_date desc, d.created_at desc)
      from public.documents d where d.customer_id = c.id and d.kind = 'invoice' and d.deleted_at is null), '[]'::jsonb),
    'quotes', coalesce((
      select jsonb_agg(jsonb_build_object('id', d.id, 'number', d.number, 'doc_date', d.doc_date, 'total_paise', d.total_paise) order by d.doc_date desc)
      from public.documents d where d.customer_id = c.id and d.kind = 'quotation' and d.deleted_at is null), '[]'::jsonb),
    'total_billed_paise', coalesce((select sum(d.total_paise) from public.documents d
      where d.customer_id = c.id and d.kind = 'invoice' and d.deleted_at is null), 0),
    'calls', coalesce((
      select jsonb_agg(jsonb_build_object('at', lc.at, 'outcome', lc.outcome, 'note', lc.note, 'follow_up_on', lc.follow_up_on,
                                          'by', (select p.full_name from public.profiles p where p.id = lc.by_user)) order by lc.at desc)
      from public.lead_calls lc join public.leads l on l.id = lc.lead_id where l.customer_id = c.id), '[]'::jsonb),
    'leads', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'status', l.status, 'follow_up_on', l.follow_up_on, 'source', l.source,
                                          'telecaller', (select p.full_name from public.profiles p where p.id = l.telecaller_id)) order by l.created_at desc)
      from public.leads l where l.customer_id = c.id and l.deleted_at is null), '[]'::jsonb)
  ) into r
  from public.customers c where c.id = p_customer and c.deleted_at is null;
  if r is null then raise exception 'Customer not found'; end if;
  return r;
end $$;

alter table public.customers enable row level security;
grant select, insert, update, delete on public.customers to authenticated;
create policy customers_select on public.customers for select to authenticated using (public.can_see_customer(id));
create policy customers_insert on public.customers for insert to authenticated with check (public.has_section('leads') or public.has_section('jobs'));
create policy customers_update on public.customers for update to authenticated using (public.has_section('leads') or public.has_section('jobs'));
create policy customers_delete on public.customers for delete to authenticated using (public.is_admin());

-- Converting a lead copies the customer's address and map link onto the job.
create or replace function public.convert_lead(p_lead uuid, p_technician uuid, p_scheduled timestamptz)
returns public.jobs
language plpgsql security definer set search_path = public as $$
declare
  l public.leads;
  c public.customers;
  j public.jobs;
begin
  if not public.has_section('jobs') then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into l from public.leads where id = p_lead for update;
  if l.id is null then raise exception 'Lead not found'; end if;
  if l.converted_job_id is not null then
    select * into j from public.jobs where id = l.converted_job_id;
    return j;
  end if;
  select * into c from public.customers where id = l.customer_id;
  insert into public.jobs(customer_name, customer_phone, address, map_url, notes, technician_id, scheduled_at, lead_id, customer_id)
  values (coalesce(c.name, l.name), l.phone, coalesce(c.address, c.area, l.area), c.map_url,
          concat_ws(E'\n', nullif(l.notes, ''), case when c.ac_units is not null then 'AC: ' || c.ac_units end),
          p_technician, p_scheduled, l.id, l.customer_id)
  returning * into j;
  update public.leads set converted_job_id = j.id, status = 'converted' where id = l.id;
  return j;
end $$;

-- ============ technician sees customer contact for 24 hours only ============
-- Technicians no longer read the jobs table (which holds the phone); they read tech_jobs,
-- where the phone is blank once 24 hours have passed since the job was completed or cancelled.
create or replace function public.is_my_job(p_job uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.jobs j where j.id = p_job and j.technician_id = auth.uid() and j.deleted_at is null)
     and public.is_active()
$$;

drop policy jobs_select on public.jobs;
create policy jobs_select on public.jobs for select to authenticated using (public.has_section('jobs'));

drop policy job_events_select on public.job_events;
create policy job_events_select on public.job_events for select to authenticated using (
  public.has_section('jobs') or public.is_my_job(job_id));

create or replace view public.tech_jobs as
  select j.id, j.job_no, j.customer_name,
         case when j.closed_at is not null and j.closed_at < now() - interval '24 hours' then null else j.customer_phone end as customer_phone,
         (j.closed_at is not null and j.closed_at < now() - interval '24 hours') as contact_hidden,
         j.address, j.map_url, j.ac_brand, j.ac_type, j.ac_tonnage, j.job_type, j.scheduled_at, j.notes,
         j.technician_id, j.status, j.photos_required_reached, j.photos_required_complete,
         j.work_done, j.work_notes, j.parts_used, j.lead_id, j.created_by, j.created_at, j.updated_at, j.deleted_at, j.closed_at
    from public.jobs j
   where j.technician_id = auth.uid() and j.deleted_at is null and public.app_role() = 'technician';
revoke all on public.tech_jobs from public, anon;
grant select on public.tech_jobs to authenticated;

drop policy documents_select on public.documents;
create policy documents_select on public.documents for select to authenticated using (
  public.is_active() and (
    (created_by = auth.uid() and deleted_at is null
      and (public.app_role() <> 'technician' or created_at > now() - interval '24 hours'))
    or public.has_section(public.doc_section(kind))));

drop policy documents_insert on public.documents;
create policy documents_insert on public.documents for insert to authenticated with check (
  public.is_active() and created_by = auth.uid() and (
    public.has_section(public.doc_section(kind))
    or (public.app_role() = 'technician' and kind = 'invoice' and (job_id is null or public.is_my_job(job_id)))
  ));

-- Job steps, now also recording when a job closed (for the 24-hour contact rule).
create or replace function public.set_job_status(
  p_job uuid, p_to text, p_lat double precision, p_lng double precision, p_note text,
  p_work_done jsonb default null, p_work_notes text default null, p_parts text default null)
returns public.jobs
language plpgsql security definer set search_path = public as $$
declare
  me text := public.app_role();
  j public.jobs;
  flow text[] := array['assigned','accepted','reached_site','completed','billed'];
  photo_step text;
begin
  if me is null or me = 'telecaller' then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into j from public.jobs where id = p_job and deleted_at is null for update;
  if j.id is null then raise exception 'Job not found'; end if;
  if me = 'technician' and j.technician_id is distinct from auth.uid() then
    raise exception 'This job is not assigned to you' using errcode = '42501';
  end if;
  if me = 'manager' and not public.has_section('jobs') then raise exception 'Not allowed' using errcode = '42501'; end if;

  if j.status <> p_to then
    if j.status in ('billed','cancelled') then raise exception 'This job is closed'; end if;
    if p_to = 'cancelled' then
      if me not in ('main_admin','manager') then raise exception 'Not allowed' using errcode = '42501'; end if;
    elsif array_position(flow, p_to) is distinct from array_position(flow, j.status) + 1 then
      raise exception 'Do the steps in order';
    end if;

    if me = 'technician' and p_to in ('reached_site','completed') and (p_lat is null or p_lng is null) then
      raise exception 'Location is needed for this step';
    end if;

    photo_step := case p_to when 'reached_site' then 'reached_site' when 'completed' then 'complete' end;
    if (p_to = 'reached_site' and j.photos_required_reached) or (p_to = 'completed' and j.photos_required_complete) then
      if not exists (select 1 from public.photos where owner_table = 'jobs' and owner_id = j.id and step = photo_step) then
        raise exception 'Add at least one photo for this step';
      end if;
    end if;

    update public.jobs
       set status = p_to,
           work_done = coalesce(p_work_done, work_done),
           work_notes = coalesce(p_work_notes, work_notes),
           parts_used = coalesce(p_parts, parts_used),
           closed_at = case when p_to in ('completed','cancelled') then coalesce(closed_at, now()) else closed_at end
     where id = j.id
    returning * into j;

    insert into public.job_events(job_id, status, by_user, lat, lng, note)
    values (j.id, p_to, auth.uid(), p_lat, p_lng, p_note)
    on conflict (job_id, status) do nothing;
  end if;

  if me = 'technician' and j.closed_at is not null and j.closed_at < now() - interval '24 hours' then
    j.customer_phone := null;
  end if;
  return j;
end $$;

-- Jobs that were already closed count from now.
update public.jobs set closed_at = coalesce(closed_at, updated_at) where status in ('completed','billed','cancelled');

-- ============ expenses ============
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id),
  day date not null default ((now() at time zone 'Asia/Kolkata')::date),
  category text not null check (category in ('petrol','purchase','other')),
  amount_paise integer not null check (amount_paise > 0),
  paid_by text not null default 'cash' check (paid_by in ('cash','upi','card','bank')),
  vendor text,
  note text,
  job_id uuid references public.jobs(id),
  company boolean not null default false,
  client_key uuid unique,
  created_by uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (company or user_id is not null)
);
create index expenses_day_idx on public.expenses (day desc, user_id);

alter table public.expenses enable row level security;
grant select, insert, update, delete on public.expenses to authenticated;
create policy expenses_select on public.expenses for select to authenticated using (
  public.is_active() and ((user_id = auth.uid() and deleted_at is null) or public.has_section('expenses')));
create policy expenses_insert on public.expenses for insert to authenticated with check (
  public.is_active() and created_by = auth.uid() and (
    (not company and user_id = auth.uid()) or public.has_section('expenses')));
create policy expenses_update on public.expenses for update to authenticated
  using ((user_id = auth.uid() and created_by = auth.uid() and public.is_active()
          and day = (now() at time zone 'Asia/Kolkata')::date) or public.has_section('expenses'))
  with check ((not company and user_id = auth.uid()) or public.has_section('expenses'));
create policy expenses_delete on public.expenses for delete to authenticated using (public.is_admin());

alter table public.photos drop constraint photos_owner_table_check;
alter table public.photos add constraint photos_owner_table_check
  check (owner_table in ('attendance','jobs','leads','documents','expenses','customers'));

-- ============ check-out with cash in hand ============
alter table public.attendance add column cash_in_hand_paise integer check (cash_in_hand_paise >= 0);

drop function public.check_out(double precision, double precision);
create function public.check_out(p_lat double precision, p_lng double precision, p_cash integer)
returns public.attendance
language plpgsql security definer set search_path = public as $$
declare r public.attendance;
begin
  if not public.is_active() then raise exception 'Your account is disabled' using errcode = '42501'; end if;
  if p_cash is null or p_cash < 0 then raise exception 'Enter the cash in hand (0 if none)'; end if;
  update public.attendance
     set check_out_at = coalesce(check_out_at, now()),
         check_out_lat = coalesce(check_out_lat, p_lat),
         check_out_lng = coalesce(check_out_lng, p_lng),
         cash_in_hand_paise = p_cash
   where user_id = auth.uid() and day = (now() at time zone 'Asia/Kolkata')::date
  returning * into r;
  if r.id is null then raise exception 'Check in first'; end if;
  return r;
end $$;

-- ============ route points (between check-in and check-out) ============
create table public.location_points (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id),
  at timestamptz not null,
  lat double precision not null,
  lng double precision not null,
  accuracy real,
  source text not null default 'track'
);
create index location_points_user_at_idx on public.location_points (user_id, at);
alter table public.location_points enable row level security;
grant select, delete on public.location_points to authenticated;
create policy points_select on public.location_points for select to authenticated using (
  (user_id = auth.uid() and public.is_active()) or public.has_section('team'));
create policy points_delete on public.location_points for delete to authenticated using (public.is_admin());

-- Saves a batch of points; keeps only those inside today's check-in .. check-out window.
create or replace function public.add_points(p_points jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare
  a public.attendance;
  n integer := 0;
begin
  if not public.is_active() then return 0; end if;
  select * into a from public.attendance
   where user_id = auth.uid() and day = (now() at time zone 'Asia/Kolkata')::date;
  if a.id is null then return 0; end if;
  insert into public.location_points(user_id, at, lat, lng, accuracy, source)
  select auth.uid(), x.at, x.lat, x.lng, x.accuracy, x.source
    from (
      select (e ->> 'at')::timestamptz as at, (e ->> 'lat')::double precision as lat, (e ->> 'lng')::double precision as lng,
             nullif(e ->> 'accuracy', '')::real as accuracy, coalesce(nullif(e ->> 'source', ''), 'track') as source
        from jsonb_array_elements(coalesce(p_points, '[]'::jsonb)) e
       limit 500
    ) x
   where x.lat between -90 and 90 and x.lng between -180 and 180
     and x.at >= a.check_in_at - interval '1 minute'
     and (a.check_out_at is null or x.at <= a.check_out_at)
     and x.at <= now() + interval '5 minutes';
  get diagnostics n = row_count;
  return n;
end $$;

-- ============ app versions (in-app update popup) ============
create table public.app_versions (
  version_code integer primary key,
  version_name text not null,
  apk_url text not null,
  size_bytes bigint,
  notes text,
  created_at timestamptz not null default now()
);
alter table public.app_versions enable row level security;
grant select on public.app_versions to authenticated;
create policy app_versions_select on public.app_versions for select to authenticated using (true);

-- ============ grants, logging, live updates, storage ============
revoke all on public.customers, public.expenses, public.location_points, public.app_versions from anon;

revoke all on function public.update_customer(uuid, jsonb) from public, anon;
revoke all on function public.customer_report(uuid) from public, anon;
revoke all on function public.can_see_customer(uuid) from public, anon;
revoke all on function public.is_my_job(uuid) from public, anon;
revoke all on function public.check_out(double precision, double precision, integer) from public, anon;
revoke all on function public.add_points(jsonb) from public, anon;
revoke all on function public.set_job_status(uuid, text, double precision, double precision, text, jsonb, text, text) from public, anon;
revoke all on function public.convert_lead(uuid, uuid, timestamptz) from public, anon;
revoke all on function public.norm_phone(text) from public, anon;
grant execute on function public.update_customer(uuid, jsonb) to authenticated;
grant execute on function public.customer_report(uuid) to authenticated;
grant execute on function public.can_see_customer(uuid) to authenticated;
grant execute on function public.is_my_job(uuid) to authenticated;
grant execute on function public.check_out(double precision, double precision, integer) to authenticated;
grant execute on function public.add_points(jsonb) to authenticated;
grant execute on function public.set_job_status(uuid, text, double precision, double precision, text, jsonb, text, text) to authenticated;
grant execute on function public.convert_lead(uuid, uuid, timestamptz) to authenticated;
grant execute on function public.norm_phone(text) to authenticated;

create trigger customers_activity after insert or update or delete on public.customers
  for each row execute function public.log_activity();
create trigger expenses_activity after insert or update or delete on public.expenses
  for each row execute function public.log_activity();

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.expenses, public.location_points, public.customers;
  end if;
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute $q$insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
                values ('app', 'app', true, 104857600, array['application/vnd.android.package-archive'])
                on conflict (id) do nothing$q$;
  end if;
end $$;

-- ============ daily collection per technician (for incentives) ============
-- Collection = invoices dated that day for jobs assigned to the technician, plus invoices they made without a job.
create or replace function public.tech_day_summary(p_user uuid, p_day date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_active() or not (p_user = auth.uid() or public.has_section('team') or public.has_section('bills')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select jsonb_build_object(
    'user_id', p_user,
    'day', p_day,
    'collection_paise', coalesce((select sum(d.total_paise) from public.documents d left join public.jobs j on j.id = d.job_id
        where d.kind = 'invoice' and d.deleted_at is null and d.doc_date = p_day
          and (j.technician_id = p_user or (d.job_id is null and d.created_by = p_user))), 0),
    'bills', (select count(*) from public.documents d left join public.jobs j on j.id = d.job_id
        where d.kind = 'invoice' and d.deleted_at is null and d.doc_date = p_day
          and (j.technician_id = p_user or (d.job_id is null and d.created_by = p_user))),
    'jobs_done', (select count(*) from public.job_events e join public.jobs j on j.id = e.job_id
        where e.status = 'completed' and j.technician_id = p_user and (e.at at time zone 'Asia/Kolkata')::date = p_day),
    'expenses_paise', coalesce((select sum(x.amount_paise) from public.expenses x
        where x.user_id = p_user and x.day = p_day and x.deleted_at is null), 0),
    'cash_in_hand_paise', (select a.cash_in_hand_paise from public.attendance a where a.user_id = p_user and a.day = p_day),
    'check_in_at', (select a.check_in_at from public.attendance a where a.user_id = p_user and a.day = p_day),
    'check_out_at', (select a.check_out_at from public.attendance a where a.user_id = p_user and a.day = p_day)
  ) into r;
  return r;
end $$;

create or replace function public.team_day_summary(p_day date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.has_section('team') or public.has_section('bills')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(public.tech_day_summary(p.id, p_day) || jsonb_build_object('full_name', p.full_name, 'username', p.username) order by p.full_name)
      from public.profiles p where p.role = 'technician' and p.active and p.deleted_at is null), '[]'::jsonb);
end $$;
revoke all on function public.tech_day_summary(uuid, date) from public, anon;
revoke all on function public.team_day_summary(date) from public, anon;
grant execute on function public.tech_day_summary(uuid, date) to authenticated;
grant execute on function public.team_day_summary(date) to authenticated;

-- ============ salary advances ============
create table public.advances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  day date not null default ((now() at time zone 'Asia/Kolkata')::date),
  amount_paise integer not null check (amount_paise > 0),
  paid_by text not null default 'cash' check (paid_by in ('cash','upi','card','bank')),
  note text,
  given_by uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
create index advances_user_day_idx on public.advances (user_id, day);
alter table public.advances enable row level security;
grant select, insert, update, delete on public.advances to authenticated;
revoke all on public.advances from anon;
create policy advances_select on public.advances for select to authenticated using (
  public.is_active() and (user_id = auth.uid() or public.has_section('team')));
create policy advances_insert on public.advances for insert to authenticated with check (
  public.has_section('team') and given_by = auth.uid());
create policy advances_update on public.advances for update to authenticated using (public.is_admin());
create policy advances_delete on public.advances for delete to authenticated using (public.is_admin());
create trigger advances_activity after insert or update or delete on public.advances
  for each row execute function public.log_activity();

-- ============ month report for a technician's profile ============
create or replace function public.tech_month_summary(p_user uuid, p_month date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  first_day date := date_trunc('month', p_month)::date;
  last_day date := least((date_trunc('month', p_month) + interval '1 month - 1 day')::date, (now() at time zone 'Asia/Kolkata')::date);
  days jsonb;
begin
  if not public.is_active() or not (p_user = auth.uid() or public.has_section('team')) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(public.tech_day_summary(p_user, d::date)
           || jsonb_build_object(
                'worked', exists (select 1 from public.attendance a where a.user_id = p_user and a.day = d::date),
                'advance_paise', coalesce((select sum(v.amount_paise) from public.advances v where v.user_id = p_user and v.day = d::date), 0))
           order by d), '[]'::jsonb)
    into days
    from generate_series(first_day, greatest(first_day, last_day), interval '1 day') d
   where d::date <= last_day;
  return jsonb_build_object(
    'month', to_char(first_day, 'YYYY-MM'),
    'days', days,
    'advances', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'day', v.day, 'amount_paise', v.amount_paise, 'paid_by', v.paid_by,
                          'note', v.note, 'given_by', (select p.full_name from public.profiles p where p.id = v.given_by)) order by v.day, v.created_at)
                          from public.advances v where v.user_id = p_user and v.day between first_day and (first_day + interval '1 month - 1 day')::date), '[]'::jsonb),
    'totals', jsonb_build_object(
      'worked_days', (select count(*) from jsonb_array_elements(days) x where (x ->> 'worked')::boolean),
      'days_so_far', jsonb_array_length(days),
      'collection_paise', (select coalesce(sum((x ->> 'collection_paise')::bigint), 0) from jsonb_array_elements(days) x),
      'expenses_paise', (select coalesce(sum((x ->> 'expenses_paise')::bigint), 0) from jsonb_array_elements(days) x),
      'jobs_done', (select coalesce(sum((x ->> 'jobs_done')::int), 0) from jsonb_array_elements(days) x),
      'advances_paise', coalesce((select sum(v.amount_paise) from public.advances v where v.user_id = p_user
                                  and v.day between first_day and (first_day + interval '1 month - 1 day')::date), 0)
    ));
end $$;
revoke all on function public.tech_month_summary(uuid, date) from public, anon;
grant execute on function public.tech_month_summary(uuid, date) to authenticated;

-- ============ import leads from a spreadsheet ============
-- Each row: name, phone, area, email, map_url, address, alt_phone, notes. Fills customer details that are still empty.
create or replace function public.import_leads(p_rows jsonb, p_telecaller uuid, p_source text) returns integer
language plpgsql security definer set search_path = public as $$
declare
  r jsonb;
  n integer := 0;
  cid uuid;
begin
  if not public.has_section('leads') then raise exception 'Not allowed' using errcode = '42501'; end if;
  if jsonb_array_length(coalesce(p_rows, '[]'::jsonb)) > 5000 then raise exception 'Import at most 5000 rows at a time'; end if;
  for r in select * from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
    if public.norm_phone(r ->> 'phone') is null then continue; end if;
    insert into public.leads(name, phone, area, source, notes, telecaller_id)
    values (coalesce(nullif(trim(r ->> 'name'), ''), 'Unknown'), public.norm_phone(r ->> 'phone'), nullif(trim(r ->> 'area'), ''),
            nullif(trim(p_source), ''), nullif(trim(r ->> 'notes'), ''), p_telecaller)
    returning customer_id into cid;
    update public.customers set
      area = coalesce(area, nullif(trim(r ->> 'area'), '')),
      email = coalesce(email, nullif(lower(trim(r ->> 'email')), '')),
      map_url = coalesce(map_url, nullif(trim(r ->> 'map_url'), '')),
      address = coalesce(address, nullif(trim(r ->> 'address'), '')),
      alt_phone = coalesce(alt_phone, nullif(trim(r ->> 'alt_phone'), '')),
      source = coalesce(source, nullif(trim(p_source), '')),
      updated_at = now()
    where id = cid;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.import_leads(jsonb, uuid, text) from public, anon;
grant execute on function public.import_leads(jsonb, uuid, text) to authenticated;

-- ============ server-only settings (e.g. the build publishing key) ============
-- No policies and no grants: only server functions using the service key can read it.
create table public.app_secrets (name text primary key, value text not null, updated_at timestamptz not null default now());
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from public, anon, authenticated;
