-- Fixermax Ops: who billed / who did the work on every bill, telecaller billing,
-- main-admin-only removal (kept in history), user removal, and server-only settings.

-- ============ server-only settings (Meta and Firebase keys, scheduler key) ============
-- No policies and no grants: only server functions using the service key can read it.
create table public.app_secrets (name text primary key, value text not null, updated_at timestamptz not null default now());
alter table public.app_secrets enable row level security;
revoke all on public.app_secrets from public, anon, authenticated;
insert into public.app_secrets(name, value)
values ('cron_token', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''));

-- ============ who billed and who did the work ============
alter table public.documents add column technician_id uuid references public.profiles(id);
alter table public.documents add column technician_name text;
alter table public.documents add column billed_by_name text;
alter table public.documents add column billed_by_role text;
create index documents_tech_day_idx on public.documents (technician_id, doc_date);

create or replace function public.documents_people() returns trigger
language plpgsql security definer set search_path = public as $$
declare me text := public.app_role();
begin
  if tg_op = 'INSERT' then
    select full_name, role into new.billed_by_name, new.billed_by_role from public.profiles where id = new.created_by;
    if me = 'technician' then
      new.technician_id := auth.uid();           -- a technician's own bill is always theirs
    elsif new.technician_id is null and new.job_id is not null then
      select technician_id into new.technician_id from public.jobs where id = new.job_id;
    end if;
  else
    new.billed_by_name := old.billed_by_name;
    new.billed_by_role := old.billed_by_role;
  end if;
  if tg_op = 'INSERT' or new.technician_id is distinct from old.technician_id then
    new.technician_name := (select full_name from public.profiles where id = new.technician_id);
  end if;
  return new;
end $$;
create trigger documents_people before insert or update on public.documents for each row execute function public.documents_people();
revoke execute on function public.documents_people() from public, anon, authenticated;

-- Existing bills: who made them and who did the work.
update public.documents d set
  billed_by_name = p.full_name, billed_by_role = p.role
from public.profiles p where p.id = d.created_by and d.billed_by_name is null;
update public.documents d set technician_id = coalesce(
  (select j.technician_id from public.jobs j where j.id = d.job_id),
  (select p.id from public.profiles p where p.id = d.created_by and p.role = 'technician'))
where d.technician_id is null;
update public.documents d set technician_name = (select full_name from public.profiles where id = d.technician_id) where d.technician_id is not null;

-- Daily collection now follows the bill's technician.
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
    'collection_paise', coalesce((select sum(d.total_paise) from public.documents d
        where d.kind = 'invoice' and d.deleted_at is null and d.doc_date = p_day and d.technician_id = p_user), 0),
    'bills', (select count(*) from public.documents d
        where d.kind = 'invoice' and d.deleted_at is null and d.doc_date = p_day and d.technician_id = p_user),
    'jobs_done', (select count(*) from public.job_events e join public.jobs j on j.id = e.job_id
        where e.status = 'completed' and j.technician_id = p_user and j.deleted_at is null and (e.at at time zone 'Asia/Kolkata')::date = p_day),
    'expenses_paise', coalesce((select sum(x.amount_paise) from public.expenses x
        where x.user_id = p_user and x.day = p_day and x.deleted_at is null), 0),
    'cash_in_hand_paise', (select a.cash_in_hand_paise from public.attendance a where a.user_id = p_user and a.day = p_day),
    'check_in_at', (select a.check_in_at from public.attendance a where a.user_id = p_user and a.day = p_day),
    'check_out_at', (select a.check_out_at from public.attendance a where a.user_id = p_user and a.day = p_day)
  ) into r;
  return r;
end $$;

-- Telecallers can make bills and quotes too. Only the office edits a saved bill.
drop policy documents_insert on public.documents;
create policy documents_insert on public.documents for insert to authenticated with check (
  public.is_active() and created_by = auth.uid() and (
    public.has_section(public.doc_section(kind))
    or public.app_role() = 'telecaller'
    or (public.app_role() = 'technician' and kind = 'invoice' and (job_id is null or public.is_my_job(job_id)))
  ));
drop policy documents_update on public.documents;
create policy documents_update on public.documents for update to authenticated
  using (public.has_section(public.doc_section(kind))) with check (public.has_section(public.doc_section(kind)));

-- ============ removing records: main admin only, kept in history ============
-- Removed records get deleted_at set (they vanish from lists and totals); the activity log keeps the before/after.
create or replace function public.guard_removal() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.deleted_at is distinct from old.deleted_at and auth.uid() is not null and not public.is_admin() then
    raise exception 'Only the main admin can delete' using errcode = '42501';
  end if;
  return new;
end $$;
do $$
declare t text;
begin
  foreach t in array array['jobs','documents','leads','expenses','customers'] loop
    execute format('create trigger %I_guard_removal before update on public.%I for each row execute function public.guard_removal()', t, t);
  end loop;
end $$;

create or replace function public.remove_record(p_table text, p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'Only the main admin can delete' using errcode = '42501'; end if;
  if p_table not in ('jobs','documents','leads','expenses','customers') then raise exception 'This cannot be deleted here'; end if;
  execute format('update public.%I set deleted_at = now() where id = $1 and deleted_at is null', p_table) using p_id;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Already deleted or not found'; end if;
end $$;
revoke all on function public.remove_record(text, uuid) from public, anon;
grant execute on function public.remove_record(text, uuid) to authenticated;

-- ============ removing a user ============
-- Keeps everything they did (jobs, bills, attendance, logs) but they can never sign in again,
-- and their username becomes free for someone new.
create or replace function public.remove_user(p_user uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'Only the main admin can remove users' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'You cannot remove your own login'; end if;
  update public.profiles
     set active = false, deleted_at = now(),
         username = 'x.' || substr(replace(id::text, '-', ''), 1, 12)
   where id = p_user and deleted_at is null;
  if not found then raise exception 'User not found'; end if;
  update auth.users set email = 'removed-' || p_user || '@users.fixermax.app' where id = p_user;
  delete from public.push_tokens where user_id = p_user;
  update public.leads set telecaller_id = null where telecaller_id = p_user and status in ('new', 'follow_up');
end $$;
revoke all on function public.remove_user(uuid) from public, anon;
grant execute on function public.remove_user(uuid) to authenticated;

-- ============ telecallers book jobs for their own confirmed leads ============
create or replace function public.convert_lead(p_lead uuid, p_technician uuid, p_scheduled timestamptz)
returns public.jobs
language plpgsql security definer set search_path = public as $$
declare
  l public.leads;
  c public.customers;
  j public.jobs;
begin
  select * into l from public.leads where id = p_lead and deleted_at is null for update;
  if l.id is null then raise exception 'Lead not found'; end if;
  if not (public.has_section('jobs') or (public.app_role() = 'telecaller' and coalesce(l.telecaller_id = auth.uid(), false))) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_technician is not null and not exists (select 1 from public.profiles where id = p_technician and role = 'technician' and active and deleted_at is null) then
    raise exception 'Pick an active technician';
  end if;
  if l.converted_job_id is not null then
    select * into j from public.jobs where id = l.converted_job_id;
    return j;
  end if;
  select * into c from public.customers where id = l.customer_id;
  insert into public.jobs(customer_name, customer_phone, address, map_url, notes, technician_id, scheduled_at, lead_id, customer_id, created_by)
  values (coalesce(c.name, l.name), l.phone, coalesce(c.address, c.area, l.area), c.map_url,
          concat_ws(E'\n', nullif(l.notes, ''), case when c.ac_units is not null then 'AC: ' || c.ac_units end),
          p_technician, p_scheduled, l.id, l.customer_id, auth.uid())
  returning * into j;
  update public.leads set converted_job_id = j.id, status = 'converted' where id = l.id;
  return j;
end $$;

-- Names of active technicians, for booking a job (telecallers cannot read the staff list).
create or replace function public.list_technicians() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.is_active() and public.app_role() <> 'technician' then
    coalesce((select jsonb_agg(jsonb_build_object('id', id, 'full_name', full_name) order by full_name)
              from public.profiles where role = 'technician' and active and deleted_at is null), '[]'::jsonb)
  else '[]'::jsonb end
$$;
revoke all on function public.list_technicians() from public, anon;
grant execute on function public.list_technicians() to authenticated;

-- Tapping Call stamps the call time on the lead.
create or replace function public.mark_called(p_lead uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.leads set last_called_at = now()
   where id = p_lead and deleted_at is null and (telecaller_id = auth.uid() or public.has_section('leads'));
  if not found then raise exception 'This lead is not assigned to you' using errcode = '42501'; end if;
end $$;
revoke all on function public.mark_called(uuid) from public, anon;
grant execute on function public.mark_called(uuid) to authenticated;
