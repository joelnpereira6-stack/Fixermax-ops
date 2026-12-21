-- Fixermax Ops: numbering, bill totals, check-in, job steps, lead calls

-- Consecutive numbers that never repeat: the UPDATE locks the counter row until the transaction ends.
create or replace function public.next_doc_number(p_kind text) returns text
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  update public.doc_counters set last = last + 1 where kind = p_kind returning last into n;
  if n is null then raise exception 'Unknown document kind %', p_kind; end if;
  return (case p_kind when 'invoice' then 'FXM-' else 'FXM-Q-' end) || lpad(n::text, 4, '0');
end $$;
revoke all on function public.next_doc_number(text) from public;

-- The database works out bill totals itself, so a wrong or tampered total can never be saved.
create or replace function public.documents_compute() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  sub bigint;
  taxable bigint;
begin
  select coalesce(sum(round((l ->> 'qty')::numeric * (l ->> 'ratePaise')::numeric)), 0)
    into sub from jsonb_array_elements(coalesce(new.lines, '[]'::jsonb)) l;
  new.subtotal_paise := sub;
  new.discount_paise := least(greatest(coalesce(new.discount_paise, 0), 0), sub);
  taxable := sub - new.discount_paise;
  new.gst_paise := case when coalesce(new.gst_percent, 0) > 0 then round(taxable * new.gst_percent / 100) else 0 end;
  new.total_paise := taxable + new.gst_paise;
  if tg_op = 'INSERT' and new.number is null then
    new.number := public.next_doc_number(new.kind);
  end if;
  if tg_op = 'UPDATE' then
    new.number := old.number;
    new.kind := old.kind;
  end if;
  return new;
end $$;
create trigger documents_compute before insert or update on public.documents
  for each row execute function public.documents_compute();

-- An invoice for a completed job marks that job billed.
create or replace function public.documents_mark_billed() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'invoice' and new.job_id is not null then
    update public.jobs set status = 'billed' where id = new.job_id and status = 'completed';
    if found then
      insert into public.job_events(job_id, status, by_user) values (new.job_id, 'billed', auth.uid())
      on conflict (job_id, status) do nothing;
    end if;
  end if;
  return new;
end $$;
create trigger documents_mark_billed after insert on public.documents
  for each row execute function public.documents_mark_billed();

-- Daily check-in: one per person per day; a second tap returns the first record.
create or replace function public.check_in(p_lat double precision, p_lng double precision, p_photo text)
returns public.attendance
language plpgsql security definer set search_path = public as $$
declare r public.attendance;
begin
  if not public.is_active() then raise exception 'Your account is disabled' using errcode = '42501'; end if;
  if p_lat is null or p_lng is null then raise exception 'Location is needed to check in'; end if;
  insert into public.attendance(user_id, check_in_lat, check_in_lng, check_in_photo)
  values (auth.uid(), p_lat, p_lng, p_photo)
  on conflict (user_id, day) do nothing;
  select * into r from public.attendance
   where user_id = auth.uid() and day = (now() at time zone 'Asia/Kolkata')::date;
  return r;
end $$;

create or replace function public.check_out(p_lat double precision, p_lng double precision)
returns public.attendance
language plpgsql security definer set search_path = public as $$
declare r public.attendance;
begin
  if not public.is_active() then raise exception 'Your account is disabled' using errcode = '42501'; end if;
  update public.attendance
     set check_out_at = coalesce(check_out_at, now()),
         check_out_lat = coalesce(check_out_lat, p_lat),
         check_out_lng = coalesce(check_out_lng, p_lng)
   where user_id = auth.uid() and day = (now() at time zone 'Asia/Kolkata')::date
  returning * into r;
  if r.id is null then raise exception 'Check in first'; end if;
  return r;
end $$;

-- Job steps: Accept -> Reached site -> Completed (-> Billed by invoice). Cancel by admin/manager.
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

  if j.status = p_to then return j; end if;  -- repeated tap: nothing to do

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
         parts_used = coalesce(p_parts, parts_used)
   where id = j.id
  returning * into j;

  insert into public.job_events(job_id, status, by_user, lat, lng, note)
  values (j.id, p_to, auth.uid(), p_lat, p_lng, p_note)
  on conflict (job_id, status) do nothing;
  return j;
end $$;

-- Telecaller call result
create or replace function public.record_call(p_lead uuid, p_outcome text, p_note text, p_follow_up date)
returns public.leads
language plpgsql security definer set search_path = public as $$
declare
  l public.leads;
  follow date := p_follow_up;
begin
  if not public.is_active() then raise exception 'Your account is disabled' using errcode = '42501'; end if;
  select * into l from public.leads where id = p_lead and deleted_at is null for update;
  if l.id is null then raise exception 'Lead not found'; end if;
  if l.telecaller_id is distinct from auth.uid() and not public.has_section('leads') then
    raise exception 'This lead is not assigned to you' using errcode = '42501';
  end if;
  if p_outcome not in ('converted','closed','rescheduled','no_answer') then raise exception 'Unknown outcome'; end if;
  if p_outcome = 'rescheduled' and follow is null then raise exception 'Pick a date for the follow-up call'; end if;
  if p_outcome = 'no_answer' and follow is null then
    follow := (now() at time zone 'Asia/Kolkata')::date + 1;
  end if;
  if p_outcome in ('converted','closed') then follow := null; end if;

  insert into public.lead_calls(lead_id, outcome, note, follow_up_on) values (l.id, p_outcome, p_note, follow);
  update public.leads
     set status = case p_outcome when 'converted' then 'converted' when 'closed' then 'closed' else 'follow_up' end,
         follow_up_on = follow,
         last_called_at = now(),
         notes = coalesce(nullif(p_note, ''), notes)
   where id = l.id
  returning * into l;
  return l;
end $$;

-- Turn a converted lead into a job (admin / manager with Jobs)
create or replace function public.convert_lead(p_lead uuid, p_technician uuid, p_scheduled timestamptz)
returns public.jobs
language plpgsql security definer set search_path = public as $$
declare
  l public.leads;
  j public.jobs;
begin
  if not public.has_section('jobs') then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into l from public.leads where id = p_lead for update;
  if l.id is null then raise exception 'Lead not found'; end if;
  if l.converted_job_id is not null then
    select * into j from public.jobs where id = l.converted_job_id;
    return j;
  end if;
  insert into public.jobs(customer_name, customer_phone, address, notes, technician_id, scheduled_at, lead_id)
  values (l.name, l.phone, l.area, l.notes, p_technician, p_scheduled, l.id)
  returning * into j;
  update public.leads set converted_job_id = j.id, status = 'converted' where id = l.id;
  return j;
end $$;

-- After the first sign-in password change
create or replace function public.password_changed() returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set must_change_password = false where id = auth.uid();
end $$;

revoke all on function public.check_in(double precision, double precision, text) from public, anon;
revoke all on function public.check_out(double precision, double precision) from public, anon;
revoke all on function public.set_job_status(uuid, text, double precision, double precision, text, jsonb, text, text) from public, anon;
revoke all on function public.record_call(uuid, text, text, date) from public, anon;
revoke all on function public.convert_lead(uuid, uuid, timestamptz) from public, anon;
revoke all on function public.password_changed() from public, anon;
revoke all on function public.log_event(text, text) from public, anon;
grant execute on function public.check_in(double precision, double precision, text) to authenticated;
grant execute on function public.check_out(double precision, double precision) to authenticated;
grant execute on function public.set_job_status(uuid, text, double precision, double precision, text, jsonb, text, text) to authenticated;
grant execute on function public.record_call(uuid, text, text, date) to authenticated;
grant execute on function public.convert_lead(uuid, uuid, timestamptz) to authenticated;
grant execute on function public.password_changed() to authenticated;
grant execute on function public.log_event(text, text) to authenticated;

-- Starting rate list (Omega quotation, Dec 2026). Admin can edit in the app.
insert into public.rate_items(name, unit, rate_paise, sort) values
  ('AC installation charge', 'Per AC', 200000, 1),
  ('Outdoor unit wall-mount stand (price + fixing)', 'Per AC', 150000, 2),
  ('Outdoor unit rubber pad (normal)', 'Per AC', 40000, 3),
  ('AC copper pipe (5/8 + 3/8)', 'Per metre', 220000, 4),
  ('AC copper pipe (5/8 + 1/4)', 'Per metre', 200000, 5),
  ('AC copper pipe (1/2 + 1/4)', 'Per metre', 180000, 6),
  ('4-core communication cable', 'Per metre', 32000, 7),
  ('3-core communication cable', 'Per metre', 28000, 8),
  ('Core cutting charge', 'Per core', 50000, 9);
