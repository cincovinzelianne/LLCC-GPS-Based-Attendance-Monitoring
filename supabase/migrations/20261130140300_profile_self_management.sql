revoke update on table public.profiles from authenticated;
revoke update (role) on table public.profiles from authenticated;

grant update (
  full_name,
  student_id,
  last_name,
  first_name,
  middle_name,
  year,
  college_department,
  section
) on table public.profiles to authenticated;
