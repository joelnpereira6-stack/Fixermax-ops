-- Fixermax Ops: who can read and write what (row level security)

create or replace function public.app_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles
  where id = auth.uid() and active and deleted_at is null
$$;

create or replace function public.is_active() returns boolean
language sql stable security definer set search_path = public as $$
  select public.app_role() is not null
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(public.app_role() = 'main_admin', false)
$$;

create or replace function public.has_section(s text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select p.role = 'main_admin' or (p.role = 'manager' and s = any (p.sections))
       from public.profiles p
      where p.id = auth.uid() and p.active and p.deleted_at is null),
    false)
$$;

create or replace function public.doc_section(kind text) returns text
language sql immutable as $$
  select case kind when 'invoice' then 'bills' else 'quotations' end
$$;

grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
revoke all on public.doc_counters from authenticated;
revoke insert, update, delete on public.activity_log from authenticated;

alter table public.profiles enable row level security;
alter table public.attendance enable row level security;
alter table public.jobs enable row level security;
alter table public.job_events enable row level security;
alter table public.photos enable row level security;
alter table public.rate_items enable row level security;
alter table public.doc_counters enable row level security;
alter table public.documents enable row level security;
alter table public.leads enable row level security;
alter table public.lead_calls enable row level security;
alter table public.activity_log enable row level security;

-- profiles: you, the main admin, and managers who assign work. Writes only via the admin-users function.
create policy profiles_select on public.profiles for select to authenticated using (
  public.is_active() and (
    id = auth.uid() or public.is_admin()
    or (public.app_role() = 'manager' and (public.has_section('team') or public.has_section('jobs') or public.has_section('leads')))
  ));

-- attendance: own rows, or Team access. Writes only via check_in / check_out.
create policy attendance_select on public.attendance for select to authenticated using (
  (user_id = auth.uid() and public.is_active()) or public.has_section('team'));
create policy attendance_delete on public.attendance for delete to authenticated using (public.is_admin());

-- jobs
create policy jobs_select on public.jobs for select to authenticated using (
  public.is_active() and ((technician_id = auth.uid() and deleted_at is null) or public.has_section('jobs')));
create policy jobs_insert on public.jobs for insert to authenticated with check (public.has_section('jobs'));
create policy jobs_update on public.jobs for update to authenticated
  using (public.has_section('jobs')) with check (public.has_section('jobs'));
create policy jobs_delete on public.jobs for delete to authenticated using (public.is_admin());

create policy job_events_select on public.job_events for select to authenticated using (
  exists (select 1 from public.jobs j where j.id = job_id));
create policy job_events_delete on public.job_events for delete to authenticated using (public.is_admin());

-- photos
create policy photos_select on public.photos for select to authenticated using (
  public.is_active() and (taken_by = auth.uid() or public.app_role() in ('main_admin','manager')));
create policy photos_insert on public.photos for insert to authenticated with check (
  public.is_active() and taken_by = auth.uid());
create policy photos_delete on public.photos for delete to authenticated using (public.is_admin());

-- rate list
create policy rates_select on public.rate_items for select to authenticated using (public.is_active());
create policy rates_insert on public.rate_items for insert to authenticated with check (
  public.has_section('bills') or public.has_section('quotations'));
create policy rates_update on public.rate_items for update to authenticated using (
  public.has_section('bills') or public.has_section('quotations'));
create policy rates_delete on public.rate_items for delete to authenticated using (public.is_admin());

-- invoices and quotations
create policy documents_select on public.documents for select to authenticated using (
  public.is_active() and ((created_by = auth.uid() and deleted_at is null) or public.has_section(public.doc_section(kind))));
create policy documents_insert on public.documents for insert to authenticated with check (
  public.is_active() and created_by = auth.uid() and (
    public.has_section(public.doc_section(kind))
    or (public.app_role() = 'technician' and kind = 'invoice'
        and (job_id is null or exists (select 1 from public.jobs j where j.id = job_id and j.technician_id = auth.uid())))
  ));
create policy documents_update on public.documents for update to authenticated using (
  (created_by = auth.uid() and public.is_active()) or public.has_section(public.doc_section(kind)));
create policy documents_delete on public.documents for delete to authenticated using (public.is_admin());

-- leads
create policy leads_select on public.leads for select to authenticated using (
  public.is_active() and ((telecaller_id = auth.uid() and deleted_at is null) or public.has_section('leads')));
create policy leads_insert on public.leads for insert to authenticated with check (public.has_section('leads'));
create policy leads_update on public.leads for update to authenticated using (public.has_section('leads'));
create policy leads_delete on public.leads for delete to authenticated using (public.is_admin());

create policy lead_calls_select on public.lead_calls for select to authenticated using (
  public.is_active() and (by_user = auth.uid() or public.has_section('leads')));
create policy lead_calls_delete on public.lead_calls for delete to authenticated using (public.is_admin());

-- activity log: main admin reads; nobody edits (rows are written by triggers only)
create policy activity_select on public.activity_log for select to authenticated using (public.is_admin());

-- Supabase also grants table access to the anon role; signed-out visitors get nothing.
revoke all on all tables in schema public from anon;
