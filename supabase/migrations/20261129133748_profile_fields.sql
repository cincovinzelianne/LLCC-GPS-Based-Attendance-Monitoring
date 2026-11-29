alter table public.profiles
  add column if not exists last_name text,
  add column if not exists first_name text,
  add column if not exists middle_name text,
  add column if not exists year text,
  add column if not exists college_department text,
  add column if not exists section text;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  full_name text;
begin
  if new.email is null or lower(new.email) not like '%@llcc.edu.ph' then
    raise exception 'OFFICIAL_LLCC_EMAIL_REQUIRED';
  end if;

  full_name := trim(concat(
    coalesce(new.raw_user_meta_data->>'first_name', ''),
    ' ',
    coalesce(new.raw_user_meta_data->>'middle_name', ''),
    ' ',
    coalesce(new.raw_user_meta_data->>'last_name', '')
  ));

  insert into public.profiles (
    id, full_name, student_id, last_name, first_name, middle_name,
    year, college_department, section
  )
  values (
    new.id,
    nullif(full_name, ''),
    nullif(new.raw_user_meta_data->>'student_id', ''),
    nullif(new.raw_user_meta_data->>'last_name', ''),
    nullif(new.raw_user_meta_data->>'first_name', ''),
    nullif(new.raw_user_meta_data->>'middle_name', ''),
    coalesce(nullif(new.raw_user_meta_data->>'year', ''), '4th Year'),
    nullif(new.raw_user_meta_data->>'college_department', ''),
    nullif(new.raw_user_meta_data->>'section', '')
  );
  return new;
end $$;
