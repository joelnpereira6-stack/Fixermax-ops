-- Every 10 minutes, ask the meta-leads function to re-check Meta for leads from the last 2 days,
-- so a lead is never lost even if Meta's instant delivery fails. (Live server only.)
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'meta-leads-sync';
    perform cron.schedule('meta-leads-sync', '*/10 * * * *', $job$
      select net.http_post(
        url := 'https://uhibcvbiilqdxjoawbkf.supabase.co/functions/v1/meta-leads',
        headers := jsonb_build_object('Content-Type', 'application/json',
                                      'x-cron-token', (select value from public.app_secrets where name = 'cron_token')),
        body := '{"op":"sync"}'::jsonb,
        timeout_milliseconds := 55000)
    $job$);
  end if;
end $$;
