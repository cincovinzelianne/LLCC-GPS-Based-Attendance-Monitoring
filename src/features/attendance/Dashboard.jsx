import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../../lib/supabase';

export default function Dashboard() {
  const [sessions, setSessions] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!supabase) return setLoading(false);
    Promise.all([
      supabase.from('sessions').select('id,title,starts_at,ends_at,venue_id,venues(id,name,lat,lng,radius_m)').eq('is_active', true).order('starts_at'),
      supabase.from('attendance').select('session_id,status,created_at'),
    ]).then(([sessionResult, attendanceResult]) => {
      setSessions(sessionResult.data || []);
      setAttendance(attendanceResult.data || []);
      setLoading(false);
    });
  }, []);
  const now = Date.now();
  if (loading) return <div className="page-status">Loading sessions...</div>;
  return (
    <div className="page">
      <div className="page-heading"><div><p className="eyebrow">Today</p><h1>Attendance dashboard</h1></div></div>
      {sessions.length === 0 ? (
        <div className="empty-state">No active sessions are available.</div>
      ) : (
        <div className="card-grid">
          {sessions.map((session) => {
            const marked = attendance.some((row) => row.session_id === session.id);
            const active = now >= new Date(session.starts_at).getTime() && now <= new Date(session.ends_at).getTime();
            return (
              <article className="card" key={session.id}>
                <div className="card-head"><span className={`status-dot ${active ? 'live' : ''}`}></span><span>{active ? 'Open now' : 'Scheduled'}</span></div>
                <h2>{session.title}</h2>
                <p>{session.venues?.name || 'Venue unavailable'}</p>
                <p className="muted">{new Date(session.starts_at).toLocaleString()} - {new Date(session.ends_at).toLocaleString()}</p>
                {marked ? <span className="badge success-badge">Marked</span> : <Link className="secondary" to={`/attend/${session.id}`}>Open session</Link>}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
