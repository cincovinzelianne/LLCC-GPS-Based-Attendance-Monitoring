grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.venues, public.sessions, public.attendance to authenticated;
grant insert, update, delete on public.venues, public.sessions to authenticated;
grant select on public.session_attendance_counts to authenticated;

revoke insert, update, delete on public.profiles from authenticated;
grant update (full_name) on public.profiles to authenticated;

revoke insert, update, delete on public.attendance from anon, authenticated;
