import { lazy, Suspense, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useGeolocation } from '../../hooks/useGeolocation';
import { distanceMeters, isWithinAccurateRadius } from '../../lib/geo';
import { attendanceError } from '../../lib/errors';

const MapPicker = lazy(() => import('../../components/MapPicker'));

export default function AttendancePage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const { pos, getCurrent, error: geoError, refresh, refreshing } = useGeolocation();

  useEffect(() => {
    if (!supabase) return setLoading(false);
    supabase.from('sessions').select('*,venues(*)').eq('id', sessionId).single()
      .then(({ data, error }) => {
        if (error) setMessage('This session is not available.');
        setSession(data);
        setLoading(false);
      });
  }, [sessionId]);

  if (loading) return <div className="page-status">Loading session...</div>;
  if (!session) return <div className="page"><p className="alert error">{message || 'Session unavailable.'}</p></div>;

  const venue = session.venues;
  const distance = pos ? distanceMeters(pos.lat, pos.lng, venue.lat, venue.lng) : null;
  const insideRadius = distance != null && distance <= venue.radius_m;
  const locationVerified = pos != null && isWithinAccurateRadius(distance, pos.accuracy, venue.radius_m);
  const canMark = locationVerified;
  const now = Date.now();
  const timeOk = now >= new Date(session.starts_at).getTime() && now <= new Date(session.ends_at).getTime();

  async function mark() {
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
    <div className="page">
      <div className="page-heading"><div><p className="eyebrow">Mark attendance</p><h1>{session.title}</h1><p className="muted">{venue.name}</p></div></div>
      <div className="attendance-grid">
        <Suspense fallback={<div className="map-loading">Loading map...</div>}>
          <MapPicker lat={venue.lat} lng={venue.lng} radius={venue.radius_m} accuracy={pos?.accuracy} onPick={() => {}} />
        </Suspense>
        <aside className="location-panel">
          <h2>Location status</h2>
          {!pos ? <p className="status waiting">{geoMessage}</p> : (
            <>
              <p className={`status ${locationVerified ? 'success-text' : insideRadius ? 'warning-text' : 'danger-text'}`}>
                {locationVerified ? 'Inside allowed area' : insideRadius ? 'GPS accuracy overlaps venue boundary' : 'Outside allowed area'}
              </p>
              <dl className="metrics">
                <div><dt>Distance</dt><dd>{Math.round(distance)} m</dd></div>
                <div><dt>GPS accuracy</dt><dd>{Math.round(pos.accuracy)} m</dd></div>
                <div><dt>Distance + accuracy</dt><dd>{Math.ceil(distance + pos.accuracy)} m</dd></div>
                <div><dt>Allowed radius</dt><dd>{venue.radius_m} m</dd></div>
              </dl>
              {insideRadius && !locationVerified && (
                <p className="alert warning">
                  Your GPS uncertainty extends beyond the venue boundary. Move closer to the venue center or refresh for a more accurate location.
                </p>
              )}
              {!insideRadius && (
                <p className="alert warning">Move within {venue.radius_m} m of the venue, then refresh your location.</p>
              )}
            </>
          )}
          {!timeOk && <p className="alert error">Attendance is not open right now.</p>}
          {message && <p className={`alert ${message.startsWith('Attendance marked') ? 'success' : 'error'}`}>{message}</p>}
          <button className="secondary refresh-location" type="button" onClick={refresh} disabled={refreshing}>
            {refreshing ? 'Refreshing GPS...' : 'Refresh GPS location'}
          </button>
          <button className="primary mark-button" onClick={mark} disabled={submitting || !pos || !canMark || !timeOk}>
            {submitting ? 'Marking...' : 'Mark Attendance'}
          </button>
          <p className="privacy">Your location is used while this page is open and sent to verify attendance.</p>
        </aside>
      </div>
    </div>
  );
}
