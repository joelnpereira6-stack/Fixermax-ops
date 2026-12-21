-- Private photo storage (skipped automatically where the storage schema doesn't exist, e.g. local tests)
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    execute $q$insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
                values ('photos', 'photos', false, 2097152, array['image/jpeg','image/png'])
                on conflict (id) do nothing$q$;
    execute $q$create policy photos_upload on storage.objects for insert to authenticated
                with check (bucket_id = 'photos' and public.is_active())$q$;
    execute $q$create policy photos_read on storage.objects for select to authenticated
                using (bucket_id = 'photos' and public.is_active())$q$;
    execute $q$create policy photos_remove on storage.objects for delete to authenticated
                using (bucket_id = 'photos' and public.is_admin())$q$;
  end if;
end $$;
