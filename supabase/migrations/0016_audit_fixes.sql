-- Fixes from the full test (23 Dec 2026).

-- 1. Job photos: only the main admin, managers and the person who took a photo can open it
--    (the same rule as the photos list). Before, any signed-in user could.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute 'drop policy if exists photos_read on storage.objects';
    execute $q$create policy photos_read on storage.objects for select to authenticated
      using (bucket_id = 'photos' and public.is_active() and (
        owner_id = auth.uid()::text
        or public.app_role() in ('main_admin', 'manager')
        or exists (select 1 from public.photos p where p.path = name)))$q$;
  end if;
end $$;

-- 2. Deleting the only bill of a job puts the job back to "Completed", so a new bill can be made.
create or replace function public.documents_unbill() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.kind = 'invoice' and new.job_id is not null and old.deleted_at is null and new.deleted_at is not null
     and not exists (select 1 from public.documents d where d.job_id = new.job_id and d.kind = 'invoice' and d.deleted_at is null and d.id <> new.id) then
    update public.jobs set status = 'completed' where id = new.job_id and status = 'billed';
    if found then
      delete from public.job_events where job_id = new.job_id and status = 'billed';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists documents_unbill on public.documents;
create trigger documents_unbill after update of deleted_at on public.documents
  for each row execute function public.documents_unbill();

-- 3. Removing a user also hands back a removed technician's open jobs (unassigned, back to "Assigned").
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
  update public.jobs set technician_id = null, status = 'assigned'
   where technician_id = p_user and deleted_at is null and status in ('assigned', 'accepted', 'reached_site');
end $$;

-- 4. Uploading leads: a number that already has an open lead is not added again;
--    that lead gets a note instead, and empty customer details are still filled. Returns how many new leads were added.
create or replace function public.import_leads(p_rows jsonb, p_telecaller uuid, p_source text) returns integer
language plpgsql security definer set search_path = public as $$
declare
  r jsonb;
  n integer := 0;
  cid uuid;
  ph text;
  existing uuid;
  src text := nullif(trim(p_source), '');
begin
  if not public.has_section('leads') then raise exception 'Not allowed' using errcode = '42501'; end if;
  if jsonb_array_length(coalesce(p_rows, '[]'::jsonb)) > 5000 then raise exception 'Import at most 5000 rows at a time'; end if;
  for r in select * from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) loop
    ph := public.norm_phone(r ->> 'phone');
    if ph is null then continue; end if;
    existing := null;
    select id, customer_id into existing, cid from public.leads
     where phone = ph and deleted_at is null and status in ('new', 'follow_up')
     order by created_at desc limit 1;
    if existing is not null then
      update public.leads
         set notes = concat_ws(E'\n', nullif(notes, ''), 'Uploaded again' || coalesce(' from ' || src, '') || ' on ' || to_char(now() at time zone 'Asia/Kolkata', 'DD/MM/YYYY'))
       where id = existing;
    else
      insert into public.leads(name, phone, area, source, notes, telecaller_id)
      values (coalesce(nullif(trim(r ->> 'name'), ''), 'Unknown'), ph, nullif(trim(r ->> 'area'), ''),
              src, nullif(trim(r ->> 'notes'), ''), p_telecaller)
      returning customer_id into cid;
      n := n + 1;
    end if;
    -- either way, fill customer details that are still empty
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

-- 5. Re-open a day that was checked out by mistake (main admin, or a manager with Team). Logged.
create or replace function public.reopen_day(p_attendance uuid) returns public.attendance
language plpgsql security definer set search_path = public as $$
declare
  a public.attendance;
begin
  if not public.is_active() or not public.has_section('team') then
    raise exception 'Only the admin or a manager can re-open a day' using errcode = '42501';
  end if;
  select * into a from public.attendance where id = p_attendance for update;
  if a.id is null then raise exception 'Day not found'; end if;
  if a.check_out_at is null then raise exception 'This day is still open'; end if;
  insert into public.activity_log(actor_id, action, table_name, row_id, before, after)
  values (auth.uid(), 'reopen_day', 'attendance', a.id::text,
          jsonb_build_object('user_id', a.user_id, 'day', a.day, 'check_out_at', a.check_out_at, 'cash_in_hand_paise', a.cash_in_hand_paise),
          jsonb_build_object('user_id', a.user_id, 'day', a.day));
  update public.attendance
     set check_out_at = null, check_out_lat = null, check_out_lng = null, cash_in_hand_paise = null
   where id = a.id
  returning * into a;
  return a;
end $$;
revoke all on function public.reopen_day(uuid) from public, anon;
grant execute on function public.reopen_day(uuid) to authenticated;
