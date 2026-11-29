create or replace view public.session_attendance_counts
with (security_invoker = true) as
select session_id, count(*)::bigint as present_count
from public.attendance
group by session_id;

grant select on public.session_attendance_counts to authenticated;
