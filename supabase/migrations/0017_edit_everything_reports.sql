-- Edit everything after it is saved, office check-in for someone, in-app notices, sales reports.

-- ================= JOBS =================
-- Edit a job's details, date/time and technician.
--   Office (Jobs section): any job that is not billed or cancelled.
--   Telecallers / lead workers: only jobs booked from a lead, while still Assigned or Accepted.
-- Changing the technician sends the job back to "Assigned" for the new person.
create or replace function public.update_job(p_job uuid, p_fields jsonb) returns public.jobs
language plpgsql security definer set search_path = public as $$
declare
  j public.jobs;
  f jsonb := coalesce(p_fields, '{}'::jsonb);
  office boolean := public.has_section('jobs');
  new_tech uuid;
  ph text;
begin
  select * into j from public.jobs where id = p_job and deleted_at is null for update;
  if j.id is null then raise exception 'Job not found'; end if;
  if not public.is_active() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if not office then
    if not (public.can_work_leads() and j.lead_id is not null and j.status in ('assigned', 'accepted')) then
      raise exception 'Only the office can change this job' using errcode = '42501';
    end if;
  end if;
  if j.status in ('billed', 'cancelled') then raise exception 'This job is %. Restore it or edit the bill instead.', case j.status when 'billed' then 'billed' else 'cancelled' end; end if;
  if f ? 'customer_phone' then
    ph := public.norm_phone(f ->> 'customer_phone');
    if ph is null or length(ph) < 10 then raise exception 'Enter a valid 10-digit phone number'; end if;
  end if;
  if f ? 'customer_name' and nullif(trim(f ->> 'customer_name'), '') is null then raise exception 'Enter the customer name'; end if;
  if f ? 'technician_id' then
    new_tech := nullif(f ->> 'technician_id', '')::uuid;
    if new_tech is not null and not exists (select 1 from public.profiles where id = new_tech and role = 'technician' and active and deleted_at is null) then
      raise exception 'Pick an active technician';
    end if;
    if not office and j.status <> 'assigned' and new_tech is distinct from j.technician_id then
      raise exception 'The technician already accepted. Ask the office to change the technician.';
    end if;
  end if;
  update public.jobs set
    customer_name = case when f ? 'customer_name' then trim(f ->> 'customer_name') else customer_name end,
    customer_phone = coalesce(ph, customer_phone),
    address = case when f ? 'address' then nullif(trim(f ->> 'address'), '') else address end,
    map_url = case when f ? 'map_url' then nullif(trim(f ->> 'map_url'), '') else map_url end,
    notes = case when f ? 'notes' then nullif(trim(f ->> 'notes'), '') else notes end,
    job_type = case when f ? 'job_type' and nullif(trim(f ->> 'job_type'), '') is not null then trim(f ->> 'job_type') else job_type end,
    scheduled_at = case when f ? 'scheduled_at' then nullif(f ->> 'scheduled_at', '')::timestamptz else scheduled_at end,
    technician_id = case when f ? 'technician_id' then new_tech else technician_id end,
    status = case when f ? 'technician_id' and new_tech is distinct from technician_id and status in ('accepted', 'reached_site') then 'assigned' else status end
  where id = j.id
  returning * into j;
  -- a reassigned job starts again for the new technician
  if f ? 'technician_id' and j.status = 'assigned' then
    delete from public.job_events where job_id = j.id and status in ('accepted', 'reached_site');
  end if;
  return j;
end $$;
revoke all on function public.update_job(uuid, jsonb) from public, anon;
grant execute on function public.update_job(uuid, jsonb) to authenticated;

-- Office: undo the last step tapped by mistake (Accepted → Assigned, At site → Accepted, Completed → At site).
create or replace function public.job_step_back(p_job uuid) returns public.jobs
language plpgsql security definer set search_path = public as $$
declare
  j public.jobs;
  prev text;
begin
  if not public.has_section('jobs') then raise exception 'Only the office can undo a step' using errcode = '42501'; end if;
  select * into j from public.jobs where id = p_job and deleted_at is null for update;
  if j.id is null then raise exception 'Job not found'; end if;
  prev := case j.status when 'accepted' then 'assigned' when 'reached_site' then 'accepted' when 'completed' then 'reached_site' end;
  if prev is null then
    raise exception '%', case j.status when 'billed' then 'This job is billed. Delete the bill first.' when 'cancelled' then 'Use Restore for a cancelled job.' else 'Nothing to undo.' end;
  end if;
  insert into public.activity_log(actor_id, action, table_name, row_id, before, after)
  values (auth.uid(), 'job_step_back', 'jobs', j.id::text, jsonb_build_object('status', j.status, 'job_no', j.job_no), jsonb_build_object('status', prev, 'job_no', j.job_no));
  delete from public.job_events where job_id = j.id and status = j.status;
  update public.jobs set status = prev where id = j.id returning * into j;
  return j;
end $$;
revoke all on function public.job_step_back(uuid) from public, anon;
grant execute on function public.job_step_back(uuid) to authenticated;

-- Office: bring back a cancelled job, at the step it had reached.
create or replace function public.restore_job(p_job uuid) returns public.jobs
language plpgsql security definer set search_path = public as $$
declare
  j public.jobs;
  back text;
begin
  if not public.has_section('jobs') then raise exception 'Only the office can restore a job' using errcode = '42501'; end if;
  select * into j from public.jobs where id = p_job and deleted_at is null for update;
  if j.id is null then raise exception 'Job not found'; end if;
  if j.status <> 'cancelled' then raise exception 'This job is not cancelled'; end if;
  select status into back from public.job_events
   where job_id = j.id and status in ('accepted', 'reached_site', 'completed')
   order by case status when 'completed' then 3 when 'reached_site' then 2 else 1 end desc limit 1;
  delete from public.job_events where job_id = j.id and status = 'cancelled';
  update public.jobs set status = coalesce(back, 'assigned') where id = j.id returning * into j;
  return j;
end $$;
revoke all on function public.restore_job(uuid) from public, anon;
grant execute on function public.restore_job(uuid) to authenticated;

-- ================= LEADS =================
-- Add a lead by hand (a customer who calls in or walks in). If the number already has an open lead, that lead is returned.
create or replace function public.add_lead(p_name text, p_phone text, p_area text, p_notes text, p_source text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  ph text := public.norm_phone(p_phone);
  l public.leads;
begin
  if not public.can_work_leads() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if ph is null or length(ph) < 10 then raise exception 'Enter a valid 10-digit phone number'; end if;
  select * into l from public.leads where phone = ph and deleted_at is null and status in ('new', 'follow_up') order by created_at desc limit 1;
  if l.id is not null then
    return jsonb_build_object('id', l.id, 'existing', true);
  end if;
  insert into public.leads(name, phone, area, notes, source, telecaller_id)
  values (coalesce(nullif(trim(p_name), ''), 'Unknown'), ph, nullif(trim(p_area), ''), nullif(trim(p_notes), ''),
          coalesce(nullif(trim(p_source), ''), 'Added by hand'),
          case when public.app_role() = 'telecaller' then auth.uid() end)
  returning * into l;
  return jsonb_build_object('id', l.id, 'existing', false);
end $$;
revoke all on function public.add_lead(text, text, text, text, text) from public, anon;
grant execute on function public.add_lead(text, text, text, text, text) to authenticated;

-- Edit a lead: name, phone, area, notes, follow-up date; the office can also change who owns it.
create or replace function public.update_lead(p_lead uuid, p_fields jsonb) returns public.leads
language plpgsql security definer set search_path = public as $$
declare
  l public.leads;
  f jsonb := coalesce(p_fields, '{}'::jsonb);
  ph text;
  tc uuid;
  n text;
begin
  if not public.can_work_leads() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into l from public.leads where id = p_lead and deleted_at is null for update;
  if l.id is null then raise exception 'Lead not found'; end if;
  if f ? 'phone' then
    ph := public.norm_phone(f ->> 'phone');
    if ph is null or length(ph) < 10 then raise exception 'Enter a valid 10-digit phone number'; end if;
  end if;
  if f ? 'telecaller_id' then
    if not public.has_section('leads') then raise exception 'Only the office can change who owns a lead' using errcode = '42501'; end if;
    tc := nullif(f ->> 'telecaller_id', '')::uuid;
    if tc is not null and not exists (select 1 from public.profiles where id = tc and role = 'telecaller' and active and deleted_at is null) then
      raise exception 'Pick an active telecaller';
    end if;
  end if;
  n := nullif(trim(f ->> 'name'), '');
  if f ? 'name' and n is null then raise exception 'Enter the customer name'; end if;
  update public.leads set
    name = coalesce(n, name),
    phone = coalesce(ph, phone),
    area = case when f ? 'area' then nullif(trim(f ->> 'area'), '') else area end,
    notes = case when f ? 'notes' then nullif(trim(f ->> 'notes'), '') else notes end,
    follow_up_on = case when f ? 'follow_up_on' then nullif(f ->> 'follow_up_on', '')::date else follow_up_on end,
    status = case when f ? 'follow_up_on' and nullif(f ->> 'follow_up_on', '') is not null and status = 'new' then 'follow_up' else status end,
    telecaller_id = case when f ? 'telecaller_id' then tc else telecaller_id end
  where id = l.id
  returning * into l;
  if n is not null then
    update public.customers set name = n, updated_at = now() where id = l.customer_id and (name in ('Unknown', '') or name is null);
  end if;
  if ph is not null and l.customer_id is not null then
    -- the number belongs to the customer: move it if no other customer has it, otherwise link this lead to that customer
    if exists (select 1 from public.customers where phone = ph and id <> l.customer_id) then
      update public.leads set customer_id = (select id from public.customers where phone = ph) where id = l.id returning * into l;
    else
      update public.customers set phone = ph, updated_at = now() where id = l.customer_id;
    end if;
  end if;
  return l;
end $$;
revoke all on function public.update_lead(uuid, jsonb) from public, anon;
grant execute on function public.update_lead(uuid, jsonb) to authenticated;

-- Re-open a closed or booked lead so it can be called again.
--   A booked job that has not started (Assigned/Accepted) is cancelled. A job at site is left alone (refused).
--   A finished job stays as it is; the next "Confirmed" books a new job.
create or replace function public.reopen_lead(p_lead uuid, p_follow_up date default null) returns public.leads
language plpgsql security definer set search_path = public as $$
declare
  l public.leads;
  j public.jobs;
begin
  if not public.can_work_leads() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into l from public.leads where id = p_lead and deleted_at is null for update;
  if l.id is null then raise exception 'Lead not found'; end if;
  if l.status in ('new', 'follow_up') then raise exception 'This lead is already open'; end if;
  if l.converted_job_id is not null then
    select * into j from public.jobs where id = l.converted_job_id;
    if j.status = 'reached_site' then raise exception 'The technician is at the site for this job. Ask the office.'; end if;
    if j.status in ('assigned', 'accepted') then
      update public.jobs set status = 'cancelled' where id = j.id;
      insert into public.job_events(job_id, status, note) values (j.id, 'cancelled', 'Lead re-opened') on conflict (job_id, status) do nothing;
    end if;
  end if;
  insert into public.activity_log(actor_id, action, table_name, row_id, before, after)
  values (auth.uid(), 'reopen_lead', 'leads', l.id::text, jsonb_build_object('status', l.status, 'name', l.name), jsonb_build_object('status', 'follow_up', 'name', l.name));
  update public.leads
     set status = 'follow_up', converted_job_id = null,
         follow_up_on = coalesce(p_follow_up, (now() at time zone 'Asia/Kolkata')::date)
   where id = l.id
  returning * into l;
  return l;
end $$;
revoke all on function public.reopen_lead(uuid, date) from public, anon;
grant execute on function public.reopen_lead(uuid, date) to authenticated;

-- ================= CUSTOMERS =================
-- Office: change a customer's main phone (also on their open leads and open jobs).
create or replace function public.change_customer_phone(p_customer uuid, p_phone text) returns public.customers
language plpgsql security definer set search_path = public as $$
declare
  c public.customers;
  ph text := public.norm_phone(p_phone);
begin
  if not (public.has_section('leads') or public.has_section('jobs')) then raise exception 'Only the office can change the main phone' using errcode = '42501'; end if;
  if ph is null or length(ph) < 10 then raise exception 'Enter a valid 10-digit phone number'; end if;
  if exists (select 1 from public.customers where phone = ph and id <> p_customer and deleted_at is null) then
    raise exception 'Another customer already has this number';
  end if;
  select * into c from public.customers where id = p_customer and deleted_at is null for update;
  if c.id is null then raise exception 'Customer not found'; end if;
  update public.leads set phone = ph where customer_id = c.id and deleted_at is null and status in ('new', 'follow_up');
  update public.jobs set customer_phone = ph where customer_id = c.id and deleted_at is null and status in ('assigned', 'accepted', 'reached_site');
  update public.customers set phone = ph, updated_at = now() where id = c.id returning * into c;
  return c;
end $$;
revoke all on function public.change_customer_phone(uuid, text) from public, anon;
grant execute on function public.change_customer_phone(uuid, text) to authenticated;

-- ================= ATTENDANCE: office check-in / check-out for someone =================
alter table public.attendance alter column check_in_lat drop not null;
alter table public.attendance alter column check_in_lng drop not null;
alter table public.attendance add column if not exists checked_in_by uuid references public.profiles(id);
alter table public.attendance add column if not exists checked_out_by uuid references public.profiles(id);

-- In-app notices (shown as a popup when the person opens the app). Phone notifications come later with Firebase.
create table if not exists public.user_notices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id),
  title text not null,
  body text not null,
  kind text not null default 'info',
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  seen_at timestamptz
);
create index if not exists user_notices_user on public.user_notices(user_id, seen_at, created_at desc);
alter table public.user_notices enable row level security;
revoke all on public.user_notices from anon, authenticated;
grant select on public.user_notices to authenticated;
drop policy if exists notices_select on public.user_notices;
create policy notices_select on public.user_notices for select to authenticated using (user_id = auth.uid() or public.is_admin());

create or replace function public.mark_notice_seen(p_notice uuid) returns void
language sql security definer set search_path = public as $$
  update public.user_notices set seen_at = coalesce(seen_at, now()) where id = p_notice and user_id = auth.uid();
$$;
revoke all on function public.mark_notice_seen(uuid) from public, anon;
grant execute on function public.mark_notice_seen(uuid) to authenticated;

create or replace function public.ist_label(t timestamptz) returns text
language sql immutable set search_path = public as $$
  select ltrim(to_char(t at time zone 'Asia/Kolkata', 'HH12:MI AM'), '0')
$$;

-- Admin or a Team manager checks someone in (forgot to check in). Their day shows "Checked in by <name>".
create or replace function public.office_check_in(p_user uuid, p_day date, p_at timestamptz) returns public.attendance
language plpgsql security definer set search_path = public as $$
declare
  a public.attendance;
  who text;
  at_ts timestamptz := coalesce(p_at, now());
begin
  if not public.is_active() or not public.has_section('team') then raise exception 'Only the admin or a manager can do this' using errcode = '42501'; end if;
  if not exists (select 1 from public.profiles where id = p_user and active and deleted_at is null and role in ('technician', 'telecaller', 'manager')) then
    raise exception 'Pick an active team member';
  end if;
  if p_day > (now() at time zone 'Asia/Kolkata')::date then raise exception 'You cannot check someone in for a future day'; end if;
  if (at_ts at time zone 'Asia/Kolkata')::date <> p_day then raise exception 'The time must be on that day'; end if;
  if at_ts > now() + interval '5 minutes' then raise exception 'The time cannot be in the future'; end if;
  if exists (select 1 from public.attendance where user_id = p_user and day = p_day) then raise exception 'They are already checked in for that day'; end if;
  insert into public.attendance(user_id, day, check_in_at, checked_in_by) values (p_user, p_day, at_ts, auth.uid()) returning * into a;
  select full_name into who from public.profiles where id = auth.uid();
  insert into public.user_notices(user_id, title, body, kind)
  values (p_user, 'You missed check-in',
          coalesce(who, 'The office') || ' checked you in at ' || public.ist_label(at_ts) || ' on ' || to_char(p_day, 'DD/MM/YYYY') || '. Please check in yourself next time.',
          'attendance');
  insert into public.activity_log(actor_id, action, table_name, row_id, after)
  values (auth.uid(), 'office_check_in', 'attendance', a.id::text, jsonb_build_object('user_id', p_user, 'day', p_day, 'at', at_ts));
  return a;
end $$;
revoke all on function public.office_check_in(uuid, date, timestamptz) from public, anon;
grant execute on function public.office_check_in(uuid, date, timestamptz) to authenticated;

-- Admin or a Team manager checks someone out (forgot to check out), with the cash in hand if known.
create or replace function public.office_check_out(p_attendance uuid, p_at timestamptz, p_cash integer) returns public.attendance
language plpgsql security definer set search_path = public as $$
declare
  a public.attendance;
  who text;
  at_ts timestamptz := coalesce(p_at, now());
begin
  if not public.is_active() or not public.has_section('team') then raise exception 'Only the admin or a manager can do this' using errcode = '42501'; end if;
  select * into a from public.attendance where id = p_attendance for update;
  if a.id is null then raise exception 'Day not found'; end if;
  if a.check_out_at is not null then raise exception 'Already checked out'; end if;
  if at_ts < a.check_in_at then raise exception 'Check-out must be after check-in'; end if;
  if at_ts > now() + interval '5 minutes' then raise exception 'The time cannot be in the future'; end if;
  if p_cash is not null and p_cash < 0 then raise exception 'Cash cannot be negative'; end if;
  update public.attendance set check_out_at = at_ts, cash_in_hand_paise = p_cash, checked_out_by = auth.uid() where id = a.id returning * into a;
  select full_name into who from public.profiles where id = auth.uid();
  insert into public.user_notices(user_id, title, body, kind)
  values (a.user_id, 'You missed check-out',
          coalesce(who, 'The office') || ' checked you out at ' || public.ist_label(at_ts) || ' on ' || to_char(a.day, 'DD/MM/YYYY') || '. Please check out yourself next time.',
          'attendance');
  insert into public.activity_log(actor_id, action, table_name, row_id, after)
  values (auth.uid(), 'office_check_out', 'attendance', a.id::text, jsonb_build_object('user_id', a.user_id, 'day', a.day, 'at', at_ts, 'cash', p_cash));
  return a;
end $$;
revoke all on function public.office_check_out(uuid, timestamptz, integer) from public, anon;
grant execute on function public.office_check_out(uuid, timestamptz, integer) to authenticated;

-- ================= SALES REPORT =================
-- Main admin and managers with Bills. Dates are bill dates (India time). Deleted bills are left out.
create or replace function public.sales_report(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  days integer := p_to - p_from + 1;
  res jsonb;
begin
  if not public.has_section('bills') then raise exception 'Not allowed' using errcode = '42501'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Pick a valid period'; end if;
  if days > 3700 then raise exception 'Pick at most 10 years'; end if;
  with inv as (
    select d.*, coalesce(c.source, 'Not known') as src
      from public.documents d left join public.customers c on c.id = d.customer_id
     where d.kind = 'invoice' and d.deleted_at is null and d.doc_date between p_from and p_to
  ), prev as (
    select coalesce(sum(total_paise), 0) billed, count(*) n from public.documents
     where kind = 'invoice' and deleted_at is null and doc_date between p_from - days and p_from - 1
  ), lines as (
    select coalesce(nullif(trim(l ->> 'description'), ''), nullif(trim(l ->> 'name'), ''), 'Item') as item,
           coalesce((l ->> 'qty')::numeric, 1) as qty,
           round(coalesce((l ->> 'qty')::numeric, 1) * coalesce((l ->> 'ratePaise')::numeric, 0)) as amount
      from inv, jsonb_array_elements(coalesce(inv.lines, '[]'::jsonb)) l
  )
  select jsonb_build_object(
    'from', p_from, 'to', p_to,
    'totals', (select jsonb_build_object(
        'bills', count(*), 'billed', coalesce(sum(total_paise), 0), 'collected', coalesce(sum(paid_paise), 0),
        'pending', coalesce(sum(greatest(total_paise - paid_paise, 0)), 0),
        'avg', coalesce(round(avg(total_paise)), 0),
        'customers', count(distinct coalesce(customer_id::text, customer_phone, customer_name)),
        'paid_bills', count(*) filter (where payment_status = 'paid'),
        'unpaid_bills', count(*) filter (where payment_status <> 'paid')) from inv),
    'previous', (select jsonb_build_object('billed', billed, 'bills', n) from prev),
    'quotations', (select jsonb_build_object('count', count(*), 'amount', coalesce(sum(total_paise), 0)) from public.documents
                    where kind = 'quotation' and deleted_at is null and doc_date between p_from and p_to),
    'by_day', case when days <= 93 then (
        select jsonb_agg(jsonb_build_object('d', g::date, 'billed', coalesce(x.billed, 0), 'collected', coalesce(x.collected, 0), 'bills', coalesce(x.n, 0)) order by g)
          from generate_series(p_from, p_to, interval '1 day') g
          left join (select doc_date, sum(total_paise) billed, sum(paid_paise) collected, count(*) n from inv group by doc_date) x on x.doc_date = g::date)
      else null end,
    'by_month', (
        select jsonb_agg(jsonb_build_object('m', to_char(g, 'YYYY-MM'), 'billed', coalesce(x.billed, 0), 'collected', coalesce(x.collected, 0), 'bills', coalesce(x.n, 0)) order by g)
          from generate_series(date_trunc('month', p_from), date_trunc('month', p_to), interval '1 month') g
          left join (select date_trunc('month', doc_date) m, sum(total_paise) billed, sum(paid_paise) collected, count(*) n from inv group by 1) x on x.m = g),
    'by_tech', coalesce((select jsonb_agg(t order by (t ->> 'billed')::bigint desc) from (
        select jsonb_build_object('name', coalesce(technician_name, 'Office / no technician'), 'billed', sum(total_paise), 'collected', sum(paid_paise), 'bills', count(*)) t
          from inv group by coalesce(technician_name, 'Office / no technician')) x), '[]'::jsonb),
    'by_item', coalesce((select jsonb_agg(t order by (t ->> 'amount')::bigint desc) from (
        select jsonb_build_object('item', item, 'qty', sum(qty), 'amount', sum(amount)) t from lines group by item order by sum(amount) desc limit 15) x), '[]'::jsonb),
    'by_mode', coalesce((select jsonb_agg(jsonb_build_object('mode', coalesce(payment_mode, 'not paid'), 'amount', s, 'bills', n))
        from (select payment_mode, sum(paid_paise) s, count(*) n from inv group by payment_mode) x), '[]'::jsonb),
    'by_source', coalesce((select jsonb_agg(t order by (t ->> 'billed')::bigint desc) from (
        select jsonb_build_object('source', src, 'billed', sum(total_paise), 'bills', count(*)) t from inv group by src) x), '[]'::jsonb)
  ) into res;
  return res;
end $$;
revoke all on function public.sales_report(date, date) from public, anon;
grant execute on function public.sales_report(date, date) to authenticated;

-- ================= NEW JOB FROM A LEAD =================
-- A job created for an open lead (picked on the New job form) marks that lead Confirmed and links it.
create or replace function public.jobs_link_lead() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.lead_id is not null then
    update public.leads
       set status = 'converted', converted_job_id = new.id, last_outcome = 'converted',
           customer_id = coalesce(customer_id, new.customer_id)
     where id = new.lead_id and deleted_at is null and status in ('new', 'follow_up') and converted_job_id is null;
  end if;
  return new;
end $$;
drop trigger if exists jobs_link_lead on public.jobs;
create trigger jobs_link_lead after insert on public.jobs for each row execute function public.jobs_link_lead();

-- Office search for the New job form: customers and open leads by name or phone, newest first.
create or replace function public.find_contacts(p_q text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  q text := trim(coalesce(p_q, ''));
  digits text := regexp_replace(q, '\D', '', 'g');
begin
  if not (public.has_section('jobs') or public.has_section('leads') or public.has_section('bills')) then raise exception 'Not allowed' using errcode = '42501'; end if;
  if length(q) < 2 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x) from (
    select * from (
      select jsonb_build_object('kind', 'lead', 'id', l.id, 'customer_id', l.customer_id, 'name', l.name, 'phone', l.phone,
               'address', coalesce(c.address, c.area, l.area), 'map_url', c.map_url, 'status', l.status, 'at', coalesce(l.received_at, l.created_at)) x,
             coalesce(l.received_at, l.created_at) at
        from public.leads l left join public.customers c on c.id = l.customer_id
       where l.deleted_at is null and l.status in ('new', 'follow_up')
         and (l.name ilike '%' || q || '%' or (length(digits) >= 3 and l.phone like '%' || digits || '%'))
      union all
      select jsonb_build_object('kind', 'customer', 'id', c.id, 'customer_id', c.id, 'name', c.name, 'phone', c.phone,
               'address', coalesce(c.address, c.area), 'map_url', c.map_url, 'status', null, 'at', c.updated_at) x,
             c.updated_at at
        from public.customers c
       where c.deleted_at is null
         and (c.name ilike '%' || q || '%' or (length(digits) >= 3 and (c.phone like '%' || digits || '%' or coalesce(c.alt_phone, '') like '%' || digits || '%')))
         and not exists (select 1 from public.leads l where l.customer_id = c.id and l.deleted_at is null and l.status in ('new', 'follow_up'))
    ) u order by at desc nulls last limit 12
  ) s(x, at)), '[]'::jsonb);
end $$;
revoke all on function public.find_contacts(text) from public, anon;
grant execute on function public.find_contacts(text) to authenticated;

-- Uploading leads in parts, or the same sheet again: a number that is already a lead (any status) is skipped
-- and nothing on it changes. Only numbers that are not yet leads are added. Returns how many were added;
-- the app shows the rest as "already in leads, skipped".
create or replace function public.import_leads(p_rows jsonb, p_telecaller uuid, p_source text) returns integer
language plpgsql security definer set search_path = public as $$
declare
  r jsonb;
  n integer := 0;
  cid uuid;
  ph text;
  src text := nullif(trim(p_source), '');
begin
  if not public.has_section('leads') then raise exception 'Not allowed' using errcode = '42501'; end if;
  if jsonb_array_length(coalesce(p_rows, '[]'::jsonb)) > 5000 then raise exception 'Import at most 5000 rows at a time'; end if;
  for r in select * from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
    ph := public.norm_phone(r ->> 'phone');
    if ph is null or length(ph) < 10 then continue; end if;
    if exists (select 1 from public.leads where phone = ph and deleted_at is null) then continue; end if;
    insert into public.leads(name, phone, area, source, notes, telecaller_id)
    values (coalesce(nullif(trim(r ->> 'name'), ''), 'Unknown'), ph, nullif(trim(r ->> 'area'), ''),
            src, nullif(trim(r ->> 'notes'), ''), p_telecaller)
    returning customer_id into cid;
    n := n + 1;
    -- a customer we already knew (e.g. from a job): only fill details that are still empty
    update public.customers set
      area = coalesce(area, nullif(trim(r ->> 'area'), '')),
      email = coalesce(email, nullif(lower(trim(r ->> 'email')), '')),
      map_url = coalesce(map_url, nullif(trim(r ->> 'map_url'), '')),
      address = coalesce(address, nullif(trim(r ->> 'address'), '')),
      alt_phone = coalesce(alt_phone, nullif(trim(r ->> 'alt_phone'), '')),
      source = coalesce(source, src),
      updated_at = now()
    where id = cid;
  end loop;
  return n;
end $$;

-- ================= ALERTS =================
-- Main admin or a Team manager sends an alert to one person or a group. It pops up in their app.
create or replace function public.send_alert(p_users uuid[], p_title text, p_body text) returns integer
language plpgsql security definer set search_path = public as $$
declare
  t text := left(nullif(trim(p_title), ''), 80);
  b text := left(nullif(trim(p_body), ''), 500);
  n integer;
begin
  if not public.is_active() or not public.has_section('team') then raise exception 'Only the admin or a manager can send alerts' using errcode = '42501'; end if;
  if t is null then raise exception 'Write the alert'; end if;
  if coalesce(array_length(p_users, 1), 0) = 0 then raise exception 'Pick who gets the alert'; end if;
  if array_length(p_users, 1) > 200 then raise exception 'At most 200 people at a time'; end if;
  insert into public.user_notices(user_id, title, body, kind)
  select p.id, t, coalesce(b, ''), 'alert' from public.profiles p
   where p.id = any (p_users) and p.active and p.deleted_at is null and p.id <> auth.uid();
  get diagnostics n = row_count;
  if n = 0 then raise exception 'Nobody to send to'; end if;
  insert into public.activity_log(actor_id, action, table_name, after)
  values (auth.uid(), 'alert_sent', 'user_notices', jsonb_build_object('title', t, 'count', n));
  return n;
end $$;
revoke all on function public.send_alert(uuid[], text, text) from public, anon;
grant execute on function public.send_alert(uuid[], text, text) to authenticated;

-- Alerts and notices arrive live.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'user_notices') then
    execute 'alter publication supabase_realtime add table public.user_notices';
  end if;
end $$;

-- ================= BILLED CUSTOMERS (export) =================
-- Main admin: everyone we have billed in a period, one row per customer (by phone), for marketing and records.
create or replace function public.billed_customers(p_from date, p_to date) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare res jsonb;
begin
  if not public.is_admin() then raise exception 'Only the main admin can export customer data' using errcode = '42501'; end if;
  res := coalesce((select jsonb_agg(x order by x ->> 'last_bill' desc) from (
    select jsonb_build_object(
      'name', coalesce(max(c.name), max(d.customer_name)),
      'phone', coalesce(c.phone, public.norm_phone(d.customer_phone)),
      'alt_phone', max(c.alt_phone),
      'email', max(c.email),
      'area', max(c.area),
      'address', coalesce(max(c.address), max(d.customer_address)),
      'map_url', max(c.map_url),
      'ac_units', max(c.ac_units),
      'source', max(c.source),
      'bills', count(*),
      'billed', sum(d.total_paise),
      'paid', sum(d.paid_paise),
      'first_bill', min(d.doc_date),
      'last_bill', max(d.doc_date),
      'services', (select string_agg(distinct coalesce(nullif(trim(l ->> 'description'), ''), l ->> 'name'), ', ')
                     from public.documents d2, jsonb_array_elements(coalesce(d2.lines, '[]'::jsonb)) l
                    where d2.kind = 'invoice' and d2.deleted_at is null and d2.doc_date between p_from and p_to
                      and coalesce(d2.customer_id::text, public.norm_phone(d2.customer_phone)) = coalesce(d.customer_id::text, public.norm_phone(d.customer_phone)))
    ) x
      from public.documents d left join public.customers c on c.id = d.customer_id
     where d.kind = 'invoice' and d.deleted_at is null and d.doc_date between p_from and p_to
       and coalesce(c.phone, public.norm_phone(d.customer_phone)) is not null
     group by coalesce(d.customer_id::text, public.norm_phone(d.customer_phone)), c.phone, public.norm_phone(d.customer_phone)
  ) s), '[]'::jsonb);
  insert into public.activity_log(actor_id, action, table_name, after)
  values (auth.uid(), 'export_customers', 'customers', jsonb_build_object('from', p_from, 'to', p_to, 'count', jsonb_array_length(res)));
  return res;
end $$;
revoke all on function public.billed_customers(date, date) from public, anon;
grant execute on function public.billed_customers(date, date) to authenticated;

-- The job booked for a lead (and earlier ones), for anyone who works leads.
create or replace function public.lead_bookings(p_lead uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_work_leads() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', j.id, 'job_no', j.job_no, 'status', j.status, 'scheduled_at', j.scheduled_at, 'technician_id', j.technician_id,
      'technician_name', p.full_name, 'address', j.address, 'notes', j.notes, 'current', j.id = l.converted_job_id) order by j.created_at desc)
    from public.jobs j join public.leads l on l.id = p_lead left join public.profiles p on p.id = j.technician_id
   where j.lead_id = p_lead and j.deleted_at is null), '[]'::jsonb);
end $$;
revoke all on function public.lead_bookings(uuid) from public, anon;
grant execute on function public.lead_bookings(uuid) to authenticated;
