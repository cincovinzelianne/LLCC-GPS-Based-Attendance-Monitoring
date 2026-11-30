import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/AuthContext';
import llccLogo from '../../assets/llcc.jpg';
import { supabase } from '../../lib/supabase';

function SessionIcon({ name }) {
  const paths = {
    venue: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    time: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}

function formatTime(value) {
  return new Date(value).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function formatDate(value) {
  return new Date(value).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export default function Dashboard() {
  const [sessions, setSessions] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const { profile, user } = useAuth();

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
        const [sessionResult, attendanceResult] = await Promise.all([
          supabase.from('sessions').select('id,title,starts_at,ends_at,venue_id,venues(id,name,lat,lng,radius_m)').eq('is_active', true).order('starts_at'),
          supabase.from('attendance').select('session_id,status,created_at'),
        ]);
        if (!active) return;
        const failure = sessionResult.error || attendanceResult.error;
        if (failure) {
          setError(failure.message);
          return;
        }
        setSessions(sessionResult.data || []);
        setAttendance(attendanceResult.data || []);
        setError('');
        setLastUpdated(Date.now());
      } catch (loadError) {
        if (active) setError(loadError.message || 'Could not load your attendance dashboard.');
      } finally {
        fetching = false;
        if (active) setLoading(false);
      }
    }
    const channel = supabase.channel(`student-dashboard-${user?.id || 'session'}`)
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

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const firstName = profile?.full_name?.trim().split(/\s+/)[0] || 'Student';
  const hour = new Date(now).getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const today = new Date(now);
  const todayStart = new Date(today);
  todayStart.setHours(0, 0, 0, 0);
  const todayMarked = attendance.filter((row) => new Date(row.created_at) >= todayStart).length;
  const openCount = sessions.filter((session) => now >= new Date(session.starts_at).getTime() && now <= new Date(session.ends_at).getTime()).length;
  const upcomingCount = sessions.filter((session) => now < new Date(session.starts_at).getTime()).length;
  const dateLabel = today.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  if (loading) return <div className="page-status student-loading"><span className="student-spinner" />Loading your attendance dashboard...</div>;

  return (
    <div className="page student-dashboard">
      <header className="student-hero">
        <div className="student-hero-copy">
          <p className="student-kicker">Lapu-Lapu City College <span>·</span> Student portal</p>
          <h1>{greeting}, {firstName}</h1>
          <p className="student-hero-description">Your attendance at a glance. Check today’s sessions and keep your campus record on track.</p>
          <div className="student-hero-meta">
            <span><SessionIcon name="calendar" />{dateLabel}</span>
            {profile?.student_id && <span className="student-id-tag">Student ID <strong>{profile.student_id}</strong></span>}
          </div>
        </div>
        <div className="student-hero-seal">
          <div className="student-logo-frame"><img src={llccLogo} alt="Lapu-Lapu City College seal" /></div>
          <div><span>Attendance portal</span><strong>Present and prepared.</strong></div>
        </div>
        <span className="student-hero-orbit student-hero-orbit-one" />
        <span className="student-hero-orbit student-hero-orbit-two" />
      </header>

      {error && <p className="alert error student-dashboard-alert">{error}</p>}

      <section className="student-stat-grid" aria-label="Attendance summary">
        <article className="student-stat-card">
          <span className="student-stat-icon is-live"><i /></span>
          <div><span>Open now</span><strong>{openCount}</strong><small>Sessions accepting attendance</small></div>
        </article>
        <article className="student-stat-card">
          <span className="student-stat-icon"><SessionIcon name="calendar" /></span>
          <div><span>Marked today</span><strong>{todayMarked}</strong><small>Attendance records for today</small></div>
        </article>
        <article className="student-stat-card">
          <span className="student-stat-icon"><SessionIcon name="time" /></span>
          <div><span>Coming up</span><strong>{upcomingCount}</strong><small>Scheduled sessions ahead</small></div>
        </article>
      </section>

      <section className="student-sessions-section">
        <div className="student-section-heading">
          <div><p className="eyebrow">Your schedule</p><h2>Attendance sessions</h2><p>Choose an open session to verify your location and mark attendance.</p></div>
          <div className="student-session-heading-meta">
            <span className={`student-live-sync ${realtimeConnected ? 'is-live' : ''}`}><i />{realtimeConnected ? 'Live data' : 'Auto-refresh · 30 sec'}</span>
            {lastUpdated && <small>Updated {new Date(lastUpdated).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</small>}
            <span className="student-session-count">{sessions.length} {sessions.length === 1 ? 'session' : 'sessions'}</span>
          </div>
        </div>

        {sessions.length === 0 ? (
          <div className="student-empty-state">
            <span className="student-empty-icon"><SessionIcon name="calendar" /></span>
            <div><h3>No sessions available</h3><p>There are no active attendance sessions right now. Check back later or review your previous records.</p></div>
            <Link className="student-outline-link" to="/history">View attendance history <SessionIcon name="arrow" /></Link>
          </div>
        ) : (
          <div className="student-session-grid">
            {sessions.map((session) => {
              const startsAt = new Date(session.starts_at);
              const endsAt = new Date(session.ends_at);
              const open = now >= startsAt.getTime() && now <= endsAt.getTime();
              const upcoming = now < startsAt.getTime();
              const statusLabel = open ? 'Open now' : upcoming ? 'Upcoming' : 'Ended';
              const markedRecord = attendance.find((row) => row.session_id === session.id);
              return (
                <article className={`student-session-card ${open ? 'is-open' : ''}`} key={session.id}>
                  <div className="student-session-card-top">
                    <span className={`student-session-status ${open ? 'is-open' : upcoming ? 'is-upcoming' : 'is-ended'}`}>
                      <i />{statusLabel}
                    </span>
                    {markedRecord && <span className="student-marked-status">Marked{markedRecord.status ? ` · ${markedRecord.status}` : ''}</span>}
                  </div>
                  <h3>{session.title}</h3>
                  <p className="student-session-venue"><SessionIcon name="venue" />{session.venues?.name || 'Venue unavailable'}<span>·</span>{session.venues?.radius_m ?? '—'} m radius</p>
                  <div className="student-session-times">
                    <div><span>Date</span><strong>{formatDate(session.starts_at)}</strong></div>
                    <div><span>Time</span><strong>{formatTime(session.starts_at)} – {formatTime(session.ends_at)}</strong></div>
                  </div>
                  <div className="student-session-card-footer">
                    {markedRecord
                      ? <Link className="student-session-action is-complete" to="/history">View marked record <SessionIcon name="arrow" /></Link>
                      : <Link className="student-session-action" to={`/attend/${session.id}`}>{open ? 'Mark attendance' : upcoming ? 'View session' : 'View session details'} <SessionIcon name="arrow" /></Link>}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <footer className="student-dashboard-footer"><span>LLCC Student Attendance</span><span>Accurate location helps keep attendance records fair and reliable.</span></footer>
    </div>
  );
}
