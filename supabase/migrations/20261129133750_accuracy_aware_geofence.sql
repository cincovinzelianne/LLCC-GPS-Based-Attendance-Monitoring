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

  if p_accuracy is null or p_accuracy < 0 then
    raise exception 'INVALID_GPS_ACCURACY';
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
end $$;
