-- A new attendance day starts at 12:00 AM India time.
-- Someone still checked in from yesterday can check out until 6:00 AM (late-night work);
-- after that, yesterday's open day is left as it is and today starts fresh.
create or replace function public.check_out(p_lat double precision, p_lng double precision, p_cash integer)
returns public.attendance
language plpgsql security definer set search_path = public as $$
declare
  r public.attendance;
  ist timestamp := now() at time zone 'Asia/Kolkata';
  target uuid;
begin
  if not public.is_active() then raise exception 'Your account is disabled' using errcode = '42501'; end if;
  if p_cash is null or p_cash < 0 then raise exception 'Enter the cash in hand (0 if none)'; end if;
  select id into target from public.attendance
   where user_id = auth.uid()
     and (day = ist::date or (day = ist::date - 1 and check_out_at is null and ist::time < time '06:00'))
   order by day desc limit 1;
  if target is null then raise exception 'Check in first'; end if;
  update public.attendance
     set check_out_at = coalesce(check_out_at, now()),
         check_out_lat = coalesce(check_out_lat, p_lat),
         check_out_lng = coalesce(check_out_lng, p_lng),
         cash_in_hand_paise = p_cash
   where id = target
  returning * into r;
  return r;
end $$;
