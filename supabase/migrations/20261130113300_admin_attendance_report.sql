create or replace view public.admin_attendance_report
with (security_invoker = true) as
select
  a.id as attendance_id,
  a.user_id,
  a.session_id,
  a.created_at,
  p.last_name,
  p.first_name,
  p.middle_name,
  p.student_id,
  p.year,
  p.college_department as department,
  p.section
from public.attendance a
left join public.profiles p on p.id = a.user_id;

grant select on public.admin_attendance_report to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1
       from pg_publication_tables
       where pubname = 'supabase_realtime'
         and schemaname = 'public'
         and tablename = 'attendance'
     ) then
    execute 'alter publication supabase_realtime add table public.attendance';
  end if;
end
$$;
