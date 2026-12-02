-- Supabase's default privileges also grant EXECUTE on new functions to anon. The retention functions of
-- migration 009 already refuse anyone but a manager; this takes them away from signed-out callers too,
-- as migration 007 does for kiosk_offline_punch.
revoke execute on function public.retention_status(), public.admin_set_retention(text, boolean, text),
  public.retention_purge_now() from public, anon;
grant execute on function public.retention_status(), public.admin_set_retention(text, boolean, text),
  public.retention_purge_now() to authenticated;
