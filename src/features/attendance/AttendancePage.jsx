import { lazy, Suspense, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { useGeolocation } from '../../hooks/useGeolocation';
import { distanceMeters } from '../../lib/geo';
import { attendanceError } from '../../lib/errors';

const MapPicker = lazy(() => import('../../components/MapPicker'));

export default function AttendancePage() {
  const { sessionId } = useParams();
  const navigate = useNavigate();
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const { pos, getBest, error: geoError } = useGeolocation();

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
  const inside = distance != null && distance <= venue.radius_m && pos.accuracy <= 100;
  const now = Date.now();
  const timeOk = now >= new Date(session.starts_at).getTime() && now <= new Date(session.ends_at).getTime();

  async function mark() {
    const best = getBest();
    if (!best) return setMessage('Getting a GPS fix. Try again when the location marker appears.');
    setSubmitting(true);
    setMessage('');
    const { data, error } = await supabase.rpc('mark_attendance', {
      p_session_id: sessionId,
      p_lat: best.lat,
      p_lng: best.lng,
      p_accuracy: best.accuracy,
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
        ? 'Location timed out. Move to an open area.'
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
              <p className={`status ${inside ? 'success-text' : 'danger-text'}`}>{inside ? 'Inside allowed area' : 'Outside allowed area'}</p>
              <dl className="metrics">
                <div><dt>Distance</dt><dd>{Math.round(distance)} m</dd></div>
                <div><dt>GPS accuracy</dt><dd>{Math.round(pos.accuracy)} m</dd></div>
                <div><dt>Allowed radius</dt><dd>{venue.radius_m} m</dd></div>
              </dl>
            </>
          )}
          {!timeOk && <p className="alert error">Attendance is not open right now.</p>}
          {message && <p className={`alert ${message.startsWith('Attendance marked') ? 'success' : 'error'}`}>{message}</p>}
          <button className="primary mark-button" onClick={mark} disabled={submitting || !pos || !inside || !timeOk || pos.accuracy > 100}>
            {submitting ? 'Marking...' : 'Mark Attendance'}
          </button>
          <p className="privacy">Your location is sent once to verify this attendance and is not tracked continuously.</p>
        </aside>
      </div>
    </div>
  );
}
