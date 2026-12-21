-- Fixermax Ops v2 (part 2): daily collection for incentives, advances, month report, lead import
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

