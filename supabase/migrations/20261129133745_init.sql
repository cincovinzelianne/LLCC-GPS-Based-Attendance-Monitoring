-- =====================================================================
-- LLCC-GPS-Based-Attendance-Monitoring : initial schema
-- =====================================================================

-- ---------- TABLES ----------

create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  student_id  text unique,
  role        text not null default 'user' check (role in ('user','admin')),
  created_at  timestamptz not null default now()
);

create table public.venues (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  lat         double precision not null check (lat between -90 and 90),
  lng         double precision not null check (lng between -180 and 180),
  radius_m    integer not null default 100 check (radius_m between 20 and 1000),
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now()
);

create table public.sessions (
  id          uuid primary key default gen_random_uuid(),
  venue_id    uuid not null references public.venues(id) on delete restrict,
  title       text not null,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  late_after  timestamptz,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table public.attendance (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade,
  session_id   uuid not null references public.sessions(id) on delete cascade,
  lat          double precision not null,
  lng          double precision not null,
  accuracy_m   double precision,
  distance_m   double precision not null,
  status       text not null default 'present' check (status in ('present','late')),
  created_at   timestamptz not null default now(),
  unique (user_id, session_id)
);

create index idx_attendance_session on public.attendance(session_id);
create index idx_attendance_user_time on public.attendance(user_id, created_at desc);
create index idx_sessions_start on public.sessions(starts_at);

-- ---------- AUTO-CREATE PROFILE ON SIGN-UP ----------

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, student_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    nullif(new.raw_user_meta_data->>'student_id', '')
  );
  return new;
end $$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------- HELPER FUNCTIONS ----------

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.distance_m(
  lat1 double precision, lng1 double precision,
  lat2 double precision, lng2 double precision
) returns double precision language sql immutable as $$
  select 6371000 * 2 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) +
    cos(radians(lat1)) * cos(radians(lat2)) *
    power(sin(radians(lng2 - lng1) / 2), 2)
  )));
$$;

create or replace function public.ping()
returns text language sql stable as $$ select 'ok'; $$;

-- ---------- CORE RPC: mark_attendance ----------

create or replace function public.mark_attendance(
  p_session_id uuid,
  p_lat        double precision,
  p_lng        double precision,
  p_accuracy   double precision default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid   uuid := auth.uid();
  s     public.sessions%rowtype;
  v     public.venues%rowtype;
  dist  double precision;
  stat  text := 'present';
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;

  if p_lat is null or p_lng is null
     or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'INVALID_COORDINATES';
  end if;

  select * into s from public.sessions where id = p_session_id and is_active;
  if not found then raise exception 'SESSION_NOT_FOUND'; end if;

  if now() < s.starts_at or now() > s.ends_at then
    raise exception 'OUTSIDE_TIME_WINDOW';
  end if;

  if p_accuracy is null or p_accuracy < 0 or p_accuracy > 100 then
    raise exception 'GPS_ACCURACY_TOO_LOW';
  end if;

  select * into v from public.venues where id = s.venue_id;
  dist := public.distance_m(p_lat, p_lng, v.lat, v.lng);

  if dist > v.radius_m then
    raise exception 'OUTSIDE_RADIUS:%', round(dist);
  end if;

  if s.late_after is not null and now() > s.late_after then
    stat := 'late';
  end if;

  insert into public.attendance (user_id, session_id, lat, lng, accuracy_m, distance_m, status)
  values (uid, p_session_id, p_lat, p_lng, p_accuracy, dist, stat)
  on conflict (user_id, session_id) do nothing;

  if not found then raise exception 'ALREADY_MARKED'; end if;

  return jsonb_build_object('status', stat, 'distance_m', round(dist));
end $$;

revoke all on function public.mark_attendance(uuid, double precision, double precision, double precision) from public, anon;
grant execute on function public.mark_attendance(uuid, double precision, double precision, double precision) to authenticated;
grant execute on function public.ping() to anon, authenticated;

-- ---------- ROW LEVEL SECURITY ----------

alter table public.profiles   enable row level security;
alter table public.venues     enable row level security;
alter table public.sessions   enable row level security;
alter table public.attendance enable row level security;

-- PROFILES
create policy "profiles: read own or admin" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());

revoke update on public.profiles from authenticated, anon;
grant  update (full_name) on public.profiles to authenticated;
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- VENUES
create policy "venues: read" on public.venues
  for select to authenticated using (true);
create policy "venues: admin write" on public.venues
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- SESSIONS
create policy "sessions: read" on public.sessions
  for select to authenticated using (true);
create policy "sessions: admin write" on public.sessions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ATTENDANCE: read only; writes happen only through mark_attendance()
create policy "attendance: read own or admin" on public.attendance
  for select to authenticated using (user_id = auth.uid() or public.is_admin());
revoke insert, update, delete on public.attendance from authenticated, anon;