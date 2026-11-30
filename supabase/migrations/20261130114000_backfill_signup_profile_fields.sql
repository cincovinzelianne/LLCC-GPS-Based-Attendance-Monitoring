update public.profiles p
set
  last_name = coalesce(nullif(p.last_name, ''), nullif(u.raw_user_meta_data->>'last_name', '')),
  first_name = coalesce(nullif(p.first_name, ''), nullif(u.raw_user_meta_data->>'first_name', '')),
  middle_name = coalesce(nullif(p.middle_name, ''), nullif(u.raw_user_meta_data->>'middle_name', '')),
  year = coalesce(nullif(p.year, ''), nullif(u.raw_user_meta_data->>'year', '')),
  college_department = coalesce(nullif(p.college_department, ''), nullif(u.raw_user_meta_data->>'college_department', '')),
  section = coalesce(nullif(p.section, ''), nullif(u.raw_user_meta_data->>'section', ''))
from auth.users u
where p.id = u.id
  and (
    (nullif(p.last_name, '') is null and nullif(u.raw_user_meta_data->>'last_name', '') is not null)
    or (nullif(p.first_name, '') is null and nullif(u.raw_user_meta_data->>'first_name', '') is not null)
    or (nullif(p.middle_name, '') is null and nullif(u.raw_user_meta_data->>'middle_name', '') is not null)
    or (nullif(p.year, '') is null and nullif(u.raw_user_meta_data->>'year', '') is not null)
    or (nullif(p.college_department, '') is null and nullif(u.raw_user_meta_data->>'college_department', '') is not null)
    or (nullif(p.section, '') is null and nullif(u.raw_user_meta_data->>'section', '') is not null)
  );
