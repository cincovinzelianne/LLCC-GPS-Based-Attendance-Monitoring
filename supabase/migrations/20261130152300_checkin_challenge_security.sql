create table public.attendance_challenges (
  session_id uuid primary key references public.sessions(id) on delete cascade,
  challenge_token uuid not null,
  expires_at timestamptz not null,
  issued_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.attendance_challenges enable row level security;
revoke all on public.attendance_challenges from public, anon, authenticated;

create or replace function public.issue_attendance_challenge(p_session_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  uid uuid := auth.uid();
  s public.sessions%rowtype;
  token uuid := gen_random_uuid();
  expiry timestamptz := now() + interval '2 minutes';
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not public.is_admin() then raise exception 'ADMIN_REQUIRED'; end if;

  select * into s
  from public.sessions
  where id = p_session_id and is_active;
  if not found then raise exception 'SESSION_NOT_FOUND'; end if;

  if now() < s.starts_at or now() > s.ends_at then
    raise exception 'SESSION_NOT_OPEN';
  end if;

  insert into public.attendance_challenges (session_id, challenge_token, expires_at, issued_by)
  values (p_session_id, token, expiry, uid)
  on conflict (session_id) do update
    set challenge_token = excluded.challenge_token,
        expires_at = excluded.expires_at,
        issued_by = excluded.issued_by,
        created_at = now();

  return jsonb_build_object('token', token, 'expires_at', expiry);
end;
$$;

revoke all on function public.issue_attendance_challenge(uuid) from public, anon;
grant execute on function public.issue_attendance_challenge(uuid) to authenticated;

create or replace function public.mark_attendance(
  p_session_id uuid,
  p_lat double precision,
  p_lng double precision,
  p_accuracy double precision default null
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
begin
  raise exception 'CHECKIN_CHALLENGE_REQUIRED';
end;
$$;

create or replace function public.mark_attendance(
  p_session_id uuid,
  p_lat double precision,
  p_lng double precision,
  p_accuracy double precision,
  p_challenge_token uuid
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
declare
  uid uuid := auth.uid();
  s public.sessions%rowtype;
  v public.venues%rowtype;
  dist double precision;
  stat text := 'present';
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;

  if p_challenge_token is null or not exists (
    select 1
    from public.attendance_challenges c
    where c.session_id = p_session_id
      and c.challenge_token = p_challenge_token
      and c.expires_at > now()
  ) then
    raise exception 'CHECKIN_CHALLENGE_INVALID';
  end if;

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

  if dist + p_accuracy > v.radius_m then
    raise exception 'GPS_ACCURACY_OUTSIDE_RADIUS';
  end if;

  if s.late_after is not null and now() > s.late_after then
    stat := 'late';
  end if;

  insert into public.attendance (user_id, session_id, lat, lng, accuracy_m, distance_m, status)
  values (uid, p_session_id, p_lat, p_lng, p_accuracy, dist, stat)
  on conflict (user_id, session_id) do nothing;

  if not found then raise exception 'ALREADY_MARKED'; end if;

  return jsonb_build_object('status', stat, 'distance_m', round(dist));
end;
$$;

revoke all on function public.mark_attendance(uuid, double precision, double precision, double precision) from public, anon;
revoke all on function public.mark_attendance(uuid, double precision, double precision, double precision, uuid) from public, anon;
grant execute on function public.mark_attendance(uuid, double precision, double precision, double precision) to authenticated;
grant execute on function public.mark_attendance(uuid, double precision, double precision, double precision, uuid) to authenticated;
