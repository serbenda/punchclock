-- punchclock · migration 008: the new exports leave a trace in the access log (phase P05)
--
-- Each worker downloads their own punches, and the manager downloads the gestoría's monthly file or prints
-- every summary at once. log_access() only accepts known actions, so these are added to the list.

create or replace function public.log_access(p_action text, p_detail jsonb default '{}')
returns void language plpgsql security definer set search_path = public
as $$
begin
  if p_action not in ('login', 'export_punches', 'export_corrections', 'print_summary',
                      'export_own_punches', 'export_payroll', 'print_all_summaries') then
    raise exception 'unknown action %', p_action;
  end if;
  perform public.log_event(p_action, p_detail);
end;
$$;
