import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../app/AuthContext';
import { useGeolocation } from '../../hooks/useGeolocation';
import { distanceMeters, isWithinAccurateRadius } from '../../lib/geo';
import { attendanceError } from '../../lib/errors';

const MapPicker = lazy(() => import('../../components/MapPicker'));

export default function AttendancePage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [attendanceRecord, setAttendanceRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [dataError, setDataError] = useState('');
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [now, setNow] = useState(Date.now());
  const activeVenueId = useRef(null);
  const { user } = useAuth();
  const { pos, getCurrent, error: geoError, refresh, refreshing } = useGeolocation();

  useEffect(() => {
    let active = true;
    let fetching = false;
    if (!supabase) {
      setDataError('Supabase is not configured. Please contact your administrator.');
      setLoading(false);
      return () => { active = false; };
    }

    async function refreshSession() {
      if (fetching) return;
      fetching = true;
      try {
        const attendanceQuery = user?.id
          ? supabase.from('attendance').select('id,status,created_at,distance_m').eq('session_id', sessionId).maybeSingle()
          : Promise.resolve({ data: null, error: null });
        const [sessionResult, attendanceResult] = await Promise.all([
          supabase.from('sessions').select('*,venues(*)').eq('id', sessionId).single(),
          attendanceQuery,
        ]);
        if (!active) return;
        if (sessionResult.error) {
          setDataError('Could not load the latest session and venue details.');
          return;
        }
        activeVenueId.current = sessionResult.data.venue_id;
        setSession(sessionResult.data);
        if (attendanceResult.error) setDataError('Could not verify whether attendance has already been marked.');
        else {
          setAttendanceRecord(attendanceResult.data);
          setDataError('');
        }
        setLastUpdated(Date.now());
      } catch (loadError) {
        if (active) setDataError(loadError.message || 'Could not refresh the latest session details.');
      } finally {
        fetching = false;
        if (active) setLoading(false);
      }
    }

    const channel = supabase.channel(`attendance-session-${sessionId}-${user?.id || 'user'}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sessions', filter: `id=eq.${sessionId}` }, refreshSession)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'venues' }, (change) => {
        if (change.new?.id === activeVenueId.current || change.old?.id === activeVenueId.current) refreshSession();
      });
    if (user?.id) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table: 'attendance', filter: `user_id=eq.${user.id}` }, refreshSession);
    }
    channel.subscribe((status) => {
      if (active) setRealtimeConnected(status === 'SUBSCRIBED');
    });
    const timer = window.setInterval(refreshSession, 15000);
    refreshSession();
    return () => {
      active = false;
      window.clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [sessionId, user?.id]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (loading) return <div className="page-status">Loading session...</div>;
  if (!session) return <div className="page"><p className="alert error">{dataError || message || 'Session unavailable.'}</p></div>;

  const venue = session.venues;
  const distance = pos ? distanceMeters(pos.lat, pos.lng, venue.lat, venue.lng) : null;
  const insideRadius = distance != null && distance <= venue.radius_m;
  const locationVerified = pos != null && isWithinAccurateRadius(distance, pos.accuracy, venue.radius_m);
  const positionFresh = pos != null && now - pos.timestamp <= 15000;
  const gpsAgeSeconds = pos == null ? null : Math.max(0, Math.floor((now - pos.timestamp) / 1000));
  const timeOk = now >= new Date(session.starts_at).getTime() && now <= new Date(session.ends_at).getTime();
  const canMark = locationVerified && positionFresh && timeOk && session.is_active && !attendanceRecord && !dataError;
  const locationStatusTone = !positionFresh ? 'warning-text' : locationVerified ? 'success-text' : insideRadius ? 'warning-text' : 'danger-text';

  async function mark() {
    if (attendanceRecord) return setMessage('Attendance has already been marked for this session.');
    if (!session.is_active || !timeOk) return setMessage('Attendance is not open for this session.');
    const current = getCurrent();
    if (!current) return setMessage('Getting a GPS fix. Try again when the location marker appears.');
    if (Date.now() - current.timestamp > 15000) {
      return setMessage('Your GPS reading is outdated. Refresh your location and try again.');
    }
    const currentDistance = distanceMeters(current.lat, current.lng, venue.lat, venue.lng);
    if (currentDistance > venue.radius_m) {
      return setMessage('Your location is outside the venue radius. Move closer and refresh your GPS location.');
    }
    if (!isWithinAccurateRadius(currentDistance, current.accuracy, venue.radius_m)) {
      return setMessage(`Distance plus GPS accuracy must fit within the ${venue.radius_m} m venue radius. Move closer or refresh your location.`);
    }
    setSubmitting(true);
    setMessage('');
    const { data, error } = await supabase.rpc('mark_attendance', {
      p_session_id: sessionId,
      p_lat: current.lat,
      p_lng: current.lng,
      p_accuracy: current.accuracy,
    });
    setSubmitting(false);
    if (error) setMessage(attendanceError(error));
    else {
      setAttendanceRecord({ status: data.status, distance_m: data.distance_m, created_at: new Date().toISOString() });
      setMessage(`Attendance marked: ${data.status}, ${Math.round(data.distance_m)} m from venue.`);
      setTimeout(() => navigate('/history'), 1000);
    }
  }

  const geoMessage = geoError === 'PERMISSION_DENIED'
    ? 'Location permission denied. Enable it in browser settings.'
    : geoError === 'GEOLOCATION_UNSUPPORTED'
      ? 'This browser does not support geolocation.'
      : geoError === 'TIMEOUT'
        ? 'Location timed out. Move outdoors and refresh your location.'
        : geoError === 'POSITION_UNAVAILABLE'
          ? 'GPS position unavailable.'
          : 'Getting location...';

  return (
    <div className="page student-attendance-page">
      <header className="student-page-heading student-attendance-heading">
        <div><p className="eyebrow">Attendance check-in</p><h1>{session.title}</h1><p className="student-attendance-subtitle">{venue.name} <span>·</span> {new Date(session.starts_at).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</p></div>
        <Link className="student-outline-link" to="/">Back to sessions <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5m6 6-6-6 6-6" /></svg></Link>
      </header>
      <div className="student-attendance-facts">
        <span><strong>Venue</strong>{venue.name}</span>
        <span><strong>Session time</strong>{new Date(session.starts_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} – {new Date(session.ends_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span>
        <span><strong>Allowed radius</strong>{venue.radius_m} m</span>
      </div>
      {dataError && <p className="alert error student-dashboard-alert">{dataError}</p>}
      <div className="student-data-sync"><span className={`student-live-sync ${realtimeConnected ? 'is-live' : ''}`}><i />{realtimeConnected ? 'Live session and venue data' : 'Auto-refresh · 15 sec'}</span>{lastUpdated && <small>Latest data {new Date(lastUpdated).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</small>}</div>
      <div className="attendance-grid student-attendance-grid">
        <section className="student-attendance-map">
          <div className="student-attendance-map-heading"><div><p className="eyebrow">Live location</p><h2>Venue map</h2></div><span className={`student-map-live ${pos ? 'is-current' : ''}`}><i />{pos ? `GPS fix · ${gpsAgeSeconds}s ago` : geoError ? 'GPS unavailable' : 'Waiting for GPS'}</span></div>
          <Suspense fallback={<div className="map-loading">Loading map...</div>}>
            <MapPicker lat={venue.lat} lng={venue.lng} radius={venue.radius_m} gpsPosition={pos} venueLabel={`${venue.name} · venue center`} onPick={() => {}} />
          </Suspense>
          <p className="student-map-caption">Blue pin: saved venue center · Blue ring: allowed radius ({venue.radius_m} m) · Green dot: your live GPS fix · Orange ring: GPS uncertainty.</p>
        </section>
        <aside className="location-panel student-location-panel">
          <p className="eyebrow">Step 01 · Verify location</p>
          <h2>Your GPS status</h2>
          {!pos ? <p className="status waiting">{geoMessage}</p> : (
            <>
              <p className={`status ${locationStatusTone}`}>
                {!positionFresh
                  ? `GPS fix is ${gpsAgeSeconds} seconds old · refreshing for a current reading`
                  : locationVerified
                    ? 'Location verified · GPS uncertainty fits inside the boundary'
                    : insideRadius
                      ? 'GPS point is inside the radius, but accuracy cannot confirm it'
                      : 'GPS point is outside the allowed radius'}
              </p>
              <dl className="metrics">
                <div><dt>Distance to venue</dt><dd>{distance.toFixed(1)} m</dd></div>
                <div><dt>GPS uncertainty</dt><dd>±{pos.accuracy.toFixed(1)} m</dd></div>
                <div><dt>Distance + uncertainty</dt><dd>{(distance + pos.accuracy).toFixed(1)} m</dd></div>
                <div><dt>Allowed radius</dt><dd>{venue.radius_m} m</dd></div>
              </dl>
              <p className="student-location-explainer">To check in, distance plus GPS uncertainty must fit inside the saved venue radius.</p>
              {!positionFresh && <p className="alert warning">This GPS fix is older than 15 seconds. Refresh your location before marking attendance.</p>}
              {positionFresh && insideRadius && !locationVerified && (
                <p className="alert warning">
                  Your estimated point is {distance.toFixed(1)} m from the venue, but the device reports ±{pos.accuracy.toFixed(1)} m uncertainty. For this {venue.radius_m} m geofence, uncertainty must be at most {Math.max(0, venue.radius_m - distance).toFixed(1)} m. Move outdoors, enable precise location access, and refresh the GPS fix.
                </p>
              )}
              {!insideRadius && (
                <p className="alert warning">Move within {venue.radius_m} m of the venue, then refresh your location.</p>
              )}
            </>
          )}
          {!session.is_active && <p className="alert error">This session has been paused by the administrator.</p>}
          {!timeOk && <p className="alert error">Attendance is not open right now.</p>}
          {attendanceRecord && <p className="alert success">Attendance is already marked{attendanceRecord.status ? ` as ${attendanceRecord.status}` : ''}.</p>}
          {message && <p className={`alert ${message.startsWith('Attendance marked') ? 'success' : 'error'}`}>{message}</p>}
          <button className="secondary refresh-location" type="button" onClick={refresh} disabled={refreshing}>
            {refreshing ? 'Refreshing GPS...' : 'Refresh GPS location'}
          </button>
          <button className="primary mark-button" onClick={mark} disabled={submitting || !pos || !canMark}>
            {submitting ? 'Marking...' : attendanceRecord ? 'Attendance already marked' : 'Mark Attendance'}
          </button>
          {attendanceRecord && <Link className="student-session-action is-complete" to="/history">View attendance history</Link>}
          <p className="privacy">Your location is used while this page is open and sent to verify attendance.</p>
        </aside>
      </div>
    </div>
  );
}
