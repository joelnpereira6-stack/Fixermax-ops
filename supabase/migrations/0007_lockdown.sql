-- Fixermax Ops: close functions that should never be called directly over the API
-- Trigger-only and internal functions: nobody calls these directly (triggers still fire them).
revoke execute on function public.next_doc_number(text) from public, anon, authenticated;
revoke execute on function public.documents_compute() from public, anon, authenticated;
revoke execute on function public.documents_mark_billed() from public, anon, authenticated;
revoke execute on function public.log_activity() from public, anon, authenticated;
-- Access helpers are used by the security rules for signed-in users only.
revoke execute on function public.app_role() from public, anon;
revoke execute on function public.is_active() from public, anon;
revoke execute on function public.is_admin() from public, anon;
revoke execute on function public.has_section(text) from public, anon;
grant execute on function public.app_role() to authenticated;
grant execute on function public.is_active() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.has_section(text) to authenticated;
alter function public.doc_section(text) set search_path = public;
alter function public.touch_updated_at() set search_path = public;
