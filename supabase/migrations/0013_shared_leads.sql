-- Shared leads: every telecaller, the main admin and managers with Leads see and work all leads.
-- Assigning a telecaller is optional. Each lead keeps who called last, the last result and the call tags,
-- which drive the colour mark: yellow not called, blue called, green confirmed, red not picked, grey not interested.

alter table public.leads add column if not exists last_called_by uuid references public.profiles(id);
alter table public.leads add column if not exists last_outcome text;
alter table public.leads add column if not exists last_tags text[] not null default '{}';
alter table public.lead_calls add column if not exists tags text[] not null default '{}';

update public.leads l set last_outcome = c.outcome, last_called_by = coalesce(l.last_called_by, c.by_user)
  from (select distinct on (lead_id) lead_id, outcome, by_user from public.lead_calls order by lead_id, at desc) c
 where c.lead_id = l.id and l.last_outcome is null;

-- Who may work leads: any active telecaller, or the main admin / a manager with the Leads section.
create or replace function public.can_work_leads() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_active() and (public.app_role() = 'telecaller' or public.has_section('leads'))
$$;
revoke all on function public.can_work_leads() from public, anon;
grant execute on function public.can_work_leads() to authenticated;

drop policy if exists leads_select on public.leads;
create policy leads_select on public.leads for select to authenticated using (
  public.can_work_leads() and (deleted_at is null or public.has_section('leads')));

drop policy if exists lead_calls_select on public.lead_calls;
create policy lead_calls_select on public.lead_calls for select to authenticated using (
  public.can_work_leads() and exists (select 1 from public.leads l where l.id = lead_id));

-- Telecallers can open the customer behind any lead.
create or replace function public.can_see_customer(p_customer uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_active() and public.app_role() <> 'technician' and (
    public.has_section('leads') or public.has_section('jobs') or public.has_section('bills') or public.has_section('quotations')
    or (public.app_role() = 'telecaller' and exists (
      select 1 from public.leads l where l.customer_id = p_customer and l.deleted_at is null)))
$$;

-- Tapping Call: stamps the time and who called (the lead turns blue).
create or replace function public.mark_called(p_lead uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.can_work_leads() then raise exception 'Not allowed' using errcode = '42501'; end if;
  update public.leads set last_called_at = now(), last_called_by = auth.uid()
   where id = p_lead and deleted_at is null;
  if not found then raise exception 'Lead not found'; end if;
end $$;

-- How the call went, with optional tags. Anyone who works leads can record it.
drop function if exists public.record_call(uuid, text, text, date);
create or replace function public.record_call(p_lead uuid, p_outcome text, p_note text, p_follow_up date, p_tags text[] default '{}')
returns public.leads
language plpgsql security definer set search_path = public as $$
declare
  l public.leads;
  follow date := p_follow_up;
  t text[] := coalesce((select array_agg(distinct left(trim(x), 40)) from unnest(coalesce(p_tags, '{}')) x where nullif(trim(x), '') is not null), '{}');
begin
  if not public.can_work_leads() then raise exception 'Not allowed' using errcode = '42501'; end if;
  select * into l from public.leads where id = p_lead and deleted_at is null for update;
  if l.id is null then raise exception 'Lead not found'; end if;
  if p_outcome not in ('converted','closed','rescheduled','no_answer') then raise exception 'Unknown outcome'; end if;
  if array_length(t, 1) > 12 then raise exception 'Too many tags'; end if;
  if p_outcome = 'rescheduled' and follow is null then raise exception 'Pick a date for the follow-up call'; end if;
  if p_outcome = 'no_answer' and follow is null then follow := (now() at time zone 'Asia/Kolkata')::date + 1; end if;
  if p_outcome in ('converted','closed') then follow := null; end if;

  insert into public.lead_calls(lead_id, outcome, note, follow_up_on, tags) values (l.id, p_outcome, p_note, follow, t);
  update public.leads
     set status = case p_outcome when 'converted' then 'converted' when 'closed' then 'closed' else 'follow_up' end,
         follow_up_on = follow, last_called_at = now(), last_called_by = auth.uid(),
         last_outcome = p_outcome, last_tags = t,
         notes = coalesce(nullif(p_note, ''), notes)
   where id = l.id
  returning * into l;
  return l;
end $$;
revoke all on function public.record_call(uuid, text, text, date, text[]) from public, anon;
grant execute on function public.record_call(uuid, text, text, date, text[]) to authenticated;

-- Give the lead (and its customer) a proper name, e.g. after the call.
create or replace function public.set_lead_name(p_lead uuid, p_name text) returns public.leads
language plpgsql security definer set search_path = public as $$
declare
  l public.leads;
  n text := nullif(trim(p_name), '');
begin
  if not public.can_work_leads() then raise exception 'Not allowed' using errcode = '42501'; end if;
  if n is null then raise exception 'Type the customer name'; end if;
  if length(n) > 80 then raise exception 'Name is too long'; end if;
  select * into l from public.leads where id = p_lead and deleted_at is null for update;
  if l.id is null then raise exception 'Lead not found'; end if;
  update public.customers set name = n, updated_at = now()
   where id = l.customer_id and (name = l.name or name in ('Unknown', '') or name is null);
  update public.leads set name = n where id = l.id returning * into l;
  return l;
end $$;
revoke all on function public.set_lead_name(uuid, text) from public, anon;
grant execute on function public.set_lead_name(uuid, text) to authenticated;

-- Any telecaller can book the job for a confirmed lead.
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
  if not (public.has_section('jobs') or (public.app_role() = 'telecaller' and public.is_active())) then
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

-- Names only (id + name) so a lead can show who called it. Anyone who works leads may read them.
create or replace function public.staff_names() returns jsonb
language sql stable security definer set search_path = public as $$
  select case when public.can_work_leads() then
    coalesce((select jsonb_agg(jsonb_build_object('id', id, 'full_name', full_name)) from public.profiles where role <> 'technician'), '[]'::jsonb)
  else '[]'::jsonb end
$$;
revoke all on function public.staff_names() from public, anon;
grant execute on function public.staff_names() to authenticated;
