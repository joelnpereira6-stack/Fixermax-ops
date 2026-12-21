-- Live updates for the dashboard (skipped where the realtime publication doesn't exist, e.g. local tests)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.attendance, public.jobs, public.job_events, public.leads, public.documents;
  end if;
end $$;
