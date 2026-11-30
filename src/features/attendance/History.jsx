import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';

function HistoryIcon({ name }) {
  const paths = {
    records: <><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 8h8M8 12h8M8 16h5" /></>,
    present: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
    late: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

export default function History() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const { user } = useAuth();

  useEffect(() => {
    let active = true;
    let fetching = false;
    if (!supabase) {
      setError('Supabase is not configured. Please contact your administrator.');
      setLoading(false);
      return () => { active = false; };
    }
    async function refresh() {
      if (fetching) return;
      fetching = true;
      try {
        const { data, error: queryError } = await supabase.from('attendance').select('id,status,created_at,distance_m,accuracy_m,sessions(title,venues(name))').order('created_at', { ascending: false });
        if (!active) return;
        if (queryError) setError(queryError.message);
        else {
          setRows(data || []);
          setError('');
          setLastUpdated(Date.now());
        }
      } catch (loadError) {
        if (active) setError(loadError.message || 'Could not load your attendance history.');
      } finally {
        fetching = false;
        if (active) setLoading(false);
      }
    }
    const channel = supabase.channel(`student-history-${user?.id || 'session'}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sessions' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'venues' }, refresh);
    if (user?.id) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table: 'attendance', filter: `user_id=eq.${user.id}` }, refresh);
    }
    channel.subscribe((status) => {
      if (active) setRealtimeConnected(status === 'SUBSCRIBED');
    });
    const timer = window.setInterval(refresh, 30000);
    refresh();
    return () => {
      active = false;
      window.clearInterval(timer);
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  if (loading) return <div className="page-status student-loading"><span className="student-spinner" />Loading your attendance history...</div>;

  const presentCount = rows.filter((row) => row.status?.toLowerCase() === 'present').length;
  const lateCount = rows.filter((row) => row.status?.toLowerCase() === 'late').length;

  return (
    <div className="page student-history-page">
      <header className="student-page-heading">
        <div><p className="eyebrow">My records</p><h1>Attendance history</h1><p>Review your marked sessions, location distance, and GPS accuracy.</p></div>
        <Link className="student-outline-link" to="/">Back to dashboard <HistoryIcon name="arrow" /></Link>
      </header>

      {error && <p className="alert error student-dashboard-alert">{error}</p>}

      <section className="student-history-stats" aria-label="Attendance record summary">
        <article className="student-history-stat"><span className="student-stat-icon"><HistoryIcon name="records" /></span><div><span>Total records</span><strong>{rows.length}</strong></div></article>
        <article className="student-history-stat"><span className="student-stat-icon is-live"><HistoryIcon name="present" /></span><div><span>Present</span><strong>{presentCount}</strong></div></article>
        <article className="student-history-stat"><span className="student-stat-icon is-late"><HistoryIcon name="late" /></span><div><span>Late</span><strong>{lateCount}</strong></div></article>
      </section>

      <section className="student-history-panel">
        <div className="student-history-panel-heading"><div><p className="eyebrow">Verified records</p><h2>Recent attendance</h2></div><div className="student-history-heading-meta"><span className={`student-live-sync ${realtimeConnected ? 'is-live' : ''}`}><i />{realtimeConnected ? 'Live data' : 'Auto-refresh · 30 sec'}</span>{lastUpdated && <small>Updated {new Date(lastUpdated).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</small>}<span>{rows.length} {rows.length === 1 ? 'record' : 'records'}</span></div></div>
        {rows.length === 0 ? (
          <div className="student-empty-state">
            <span className="student-empty-icon"><HistoryIcon name="records" /></span>
            <div><h3>No attendance records yet</h3><p>When you mark attendance for a session, the verified record will appear here.</p></div>
            <Link className="student-outline-link" to="/">Browse available sessions <HistoryIcon name="arrow" /></Link>
          </div>
        ) : (
          <div className="student-history-table-wrap">
            <table className="student-history-table">
              <thead><tr><th>Session</th><th>Venue</th><th>Status</th><th>Distance</th><th>GPS accuracy</th><th>Marked at</th></tr></thead>
              <tbody>
                {rows.map((row) => {
                  const status = row.status?.toLowerCase() || 'present';
                  return (
                    <tr key={row.id}>
                      <td><strong className="history-session-name">{row.sessions?.title || 'Session unavailable'}</strong></td>
                      <td>{row.sessions?.venues?.name || 'Venue unavailable'}</td>
                      <td><span className={`history-status ${status}`}>{status}</span></td>
                      <td><strong className="history-measure">{Math.round(row.distance_m)} m</strong></td>
                      <td>{row.accuracy_m == null ? 'Not recorded' : `${Math.round(row.accuracy_m)} m`}</td>
                      <td><time className="history-time" dateTime={row.created_at}><strong>{new Date(row.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</strong><span>{new Date(row.created_at).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span></time></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <footer className="student-dashboard-footer"><span>LLCC Student Attendance</span><span>Location details are recorded only to verify your attendance.</span></footer>
    </div>
  );
}
