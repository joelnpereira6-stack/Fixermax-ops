-- Main admin: update the whole price list at once.
-- Each row: name, unit, rate_paise. Items are matched by name (case and spaces ignored):
-- a match gets the new unit, rate and order and is shown again; anything new is added.
-- With p_hide_missing, items not in the list are hidden from the bill builder (old bills keep their lines).
create or replace function public.import_rates(p_rows jsonb, p_hide_missing boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r jsonb;
  i integer := 0;
  added integer := 0;
  updated integer := 0;
  hidden integer := 0;
  nm text;
  rid uuid;
  seen uuid[] := '{}';
begin
  if not public.is_admin() then raise exception 'Only the main admin can update the price list' using errcode = '42501'; end if;
  if jsonb_array_length(coalesce(p_rows, '[]'::jsonb)) = 0 then raise exception 'The list is empty'; end if;
  if jsonb_array_length(p_rows) > 500 then raise exception 'At most 500 items at a time'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    i := i + 1;
    nm := regexp_replace(trim(r ->> 'name'), '\s+', ' ', 'g');
    if nm is null or nm = '' then continue; end if;
    if (r ->> 'rate_paise') is null or (r ->> 'rate_paise')::numeric < 0 then raise exception 'Row %: rate is missing', i; end if;
    select id into rid from public.rate_items
     where lower(regexp_replace(trim(name), '\s+', ' ', 'g')) = lower(nm) and not (id = any (seen))
     order by active desc, sort limit 1;
    if rid is null then
      insert into public.rate_items(name, unit, rate_paise, active, sort)
      values (nm, coalesce(nullif(trim(r ->> 'unit'), ''), 'Per item'), round((r ->> 'rate_paise')::numeric)::integer, true, i)
      returning id into rid;
      added := added + 1;
    else
      update public.rate_items
         set name = nm, unit = coalesce(nullif(trim(r ->> 'unit'), ''), unit),
             rate_paise = round((r ->> 'rate_paise')::numeric)::integer, active = true, sort = i
       where id = rid;
      updated := updated + 1;
    end if;
    seen := seen || rid;
  end loop;
  if p_hide_missing then
    update public.rate_items set active = false where active and not (id = any (seen));
    get diagnostics hidden = row_count;
  else
    -- keep the other items after the imported ones
    update public.rate_items set sort = sort + i where not (id = any (seen));
  end if;
  return jsonb_build_object('added', added, 'updated', updated, 'hidden', hidden);
end $$;
revoke all on function public.import_rates(jsonb, boolean) from public, anon;
grant execute on function public.import_rates(jsonb, boolean) to authenticated;
