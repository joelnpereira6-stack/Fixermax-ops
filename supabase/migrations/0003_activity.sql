-- Fixermax Ops: tamper-proof activity log, written by the database on every change

create or replace function public.log_activity() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  rec jsonb := to_jsonb(coalesce(new, old));
begin
  insert into public.activity_log(actor_id, action, table_name, row_id, before, after)
  values (
    auth.uid(),
    lower(tg_op),
    tg_table_name,
    rec ->> 'id',
    case when tg_op <> 'INSERT' then to_jsonb(old) end,
    case when tg_op <> 'DELETE' then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','attendance','jobs','job_events','photos','rate_items','documents','leads','lead_calls']
  loop
    execute format('create trigger %I_activity after insert or update or delete on public.%I
                    for each row execute function public.log_activity()', t, t);
  end loop;
end $$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
create trigger jobs_touch before update on public.jobs for each row execute function public.touch_updated_at();

-- App events that are not table changes (sign in, PDF shared)
create or replace function public.log_event(p_action text, p_row_id text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_active() then raise exception 'Your account is disabled' using errcode = '42501'; end if;
  if p_action not in ('sign_in','sign_out','pdf_shared') then raise exception 'Unknown event'; end if;
  insert into public.activity_log(actor_id, action, row_id) values (auth.uid(), p_action, p_row_id);
end $$;
