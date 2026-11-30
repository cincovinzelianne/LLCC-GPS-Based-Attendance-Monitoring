import { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, NavLink, Outlet } from 'react-router-dom';
import Papa from 'papaparse';
import { QRCodeSVG } from 'qrcode.react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../app/AuthContext';
import llccLogo from '../../assets/llcc.jpg';

const MapPicker = lazy(() => import('../../components/MapPicker'));

export function AdminLayout() {
  const today = new Date();
  return (
    <div className="page admin-page">
      <header className="admin-hero">
        <div className="admin-hero-copy">
          <p className="admin-hero-kicker">LLCC · Administrator workspace</p>
          <h1>Admin console</h1>
          <p>Manage campus attendance, venues, sessions, and student records from one place.</p>
        </div>
        <div className="admin-hero-meta">
          <div className="admin-seal"><img src={llccLogo} alt="Lapu-Lapu City College seal" /></div>
          <div><span>Today</span><strong>{today.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</strong><small>Attendance operations</small></div>
        </div>
        <span className="admin-hero-orbit admin-hero-orbit-one" />
        <span className="admin-hero-orbit admin-hero-orbit-two" />
      </header>
      <nav className="admin-tabs" aria-label="Admin sections">
        <NavLink end to="/admin"><span>01</span>Overview</NavLink>
        <NavLink to="/admin/students"><span>02</span>Students</NavLink>
        <NavLink to="/admin/venues"><span>03</span>Venues</NavLink>
        <NavLink to="/admin/sessions"><span>04</span>Sessions</NavLink>
        <NavLink to="/admin/attendance"><span>05</span>Reports</NavLink>
      </nav>
      <Outlet />
    </div>
  );
}

export function AdminOverview() {
  const [summary, setSummary] = useState({ users: 0, venues: 0, sessions: 0, attendanceToday: 0, openSessions: 0 });
  const [upcomingSessions, setUpcomingSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const currentTime = Date.now();
  useEffect(() => {
    if (!supabase) {
      setError('Supabase environment variables are not configured.');
      setLoading(false);
      return;
    }
    const now = new Date();
    const todayStart = new Date(now);
    todayStart.setHours(0, 0, 0, 0);
    const tomorrow = new Date(todayStart);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const nowIso = now.toISOString();
    Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'user'),
      supabase.from('venues').select('id', { count: 'exact', head: true }),
      supabase.from('sessions').select('id', { count: 'exact', head: true }),
      supabase.from('attendance').select('id', { count: 'exact', head: true }).gte('created_at', todayStart.toISOString()).lt('created_at', tomorrow.toISOString()),
      supabase.from('sessions').select('id,title,starts_at,ends_at,venues(name)').eq('is_active', true).gte('ends_at', nowIso).order('starts_at').limit(5),
      supabase.from('sessions').select('id', { count: 'exact', head: true }).eq('is_active', true).lte('starts_at', nowIso).gte('ends_at', nowIso),
    ]).then(([users, venues, sessions, attendance, upcoming, openSessions]) => {
      const failure = [users, venues, sessions, attendance, upcoming, openSessions].find((result) => result.error);
      if (failure) {
        setError(failure.error.message);
        return;
      }
      setSummary({
        users: users.count || 0,
        venues: venues.count || 0,
        sessions: sessions.count || 0,
        attendanceToday: attendance.count || 0,
        openSessions: openSessions.count || 0,
      });
      setUpcomingSessions(upcoming.data || []);
    }).catch((loadError) => {
      setError(loadError.message || 'Could not load the admin dashboard.');
    }).finally(() => setLoading(false));
  }, []);
  if (loading) return <div className="page-status">Loading admin dashboard...</div>;
  return (
    <div className="admin-overview">
      {error && <p className="alert error">{error}</p>}
      <div className="card-grid summary-grid">
        <MetricCard icon="users" label="Registered students" value={summary.users} detail="Student accounts" />
        <MetricCard icon="venues" label="Campus venues" value={summary.venues} detail="Configured locations" />
        <MetricCard icon="sessions" label="Total sessions" value={summary.sessions} detail="Scheduled in the system" />
        <MetricCard icon="attendance" label="Attendance today" value={summary.attendanceToday} detail="Records marked today" />
        <MetricCard icon="live" label="Open now" value={summary.openSessions} detail="Active attendance sessions" />
      </div>
      <div className="admin-overview-grid">
        <section className="panel admin-schedule-panel">
          <div className="section-heading"><div><p className="eyebrow">Campus schedule</p><h2>Upcoming sessions</h2><p className="muted">The next attendance windows across your venues.</p></div><Link to="/admin/sessions">Manage schedule <span aria-hidden="true">→</span></Link></div>
          {upcomingSessions.length === 0
            ? <div className="admin-empty"><span className="admin-empty-mark">—</span><strong>Nothing scheduled yet</strong><p>Create a session to begin taking attendance.</p><Link className="secondary" to="/admin/sessions">Schedule a session</Link></div>
            : upcomingSessions.map((session) => {
              const startsAt = new Date(session.starts_at);
              const endsAt = new Date(session.ends_at);
              const isLive = startsAt.getTime() <= currentTime && endsAt.getTime() >= currentTime;
              return (
              <article className="overview-session" key={session.id}>
                <span className={`status-dot ${isLive ? 'live' : ''}`} />
                <div className="overview-session-info"><strong>{session.title}</strong><p>{session.venues?.name || 'Venue unavailable'}</p><span className={`session-state ${isLive ? 'is-live' : ''}`}>{isLive ? 'Live now' : 'Upcoming'}</span></div>
                <time dateTime={session.starts_at}><span>{startsAt.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span><strong>{startsAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</strong></time>
              </article>
            );})}
        </section>
        <section className="panel admin-quick-actions">
          <div><p className="eyebrow">Operations</p><h2>Quick actions</h2><p className="muted">Common tasks for your attendance program.</p></div>
          <Link to="/admin/venues"><span className="action-number">01</span><span><strong>Create a venue</strong><small>Set a campus location and radius</small></span><b aria-hidden="true">→</b></Link>
          <Link to="/admin/sessions"><span className="action-number">02</span><span><strong>Schedule a session</strong><small>Choose a venue and attendance window</small></span><b aria-hidden="true">→</b></Link>
          <Link to="/admin/students"><span className="action-number">03</span><span><strong>Manage students</strong><small>Search registered student profiles</small></span><b aria-hidden="true">→</b></Link>
          <Link to="/admin/attendance"><span className="action-number">04</span><span><strong>View attendance reports</strong><small>Review and export student records</small></span><b aria-hidden="true">→</b></Link>
        </section>
      </div>
    </div>
  );
}

function MetricCard({ icon, label, value, detail }) {
  return (
    <article className={`card metric-card kpi-card kpi-${icon}`}>
      <div className="kpi-topline"><span className="kpi-icon"><KpiIcon name={icon} /></span><span className="kpi-detail">{detail}</span></div>
      <div><span className="kpi-label">{label}</span><strong>{value.toLocaleString()}</strong></div>
    </article>
  );
}

function KpiIcon({ name }) {
  const icons = {
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" /></>,
    venues: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    sessions: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
    attendance: <><circle cx="12" cy="12" r="9" /><path d="m8 12 2.5 2.5L16 9" /></>,
    live: <><path d="M3 12h4l3-8 4 16 3-8h4" /></>,
  };
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>;
}

export function VenuesPage() {
  const [venues, setVenues] = useState([]);
  const [form, setForm] = useState({ name: '', lat: null, lng: null, radius_m: 100 });
  const [message, setMessage] = useState('');
  const [deleteMessage, setDeleteMessage] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [locationAccuracy, setLocationAccuracy] = useState(null);
  const [locating, setLocating] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const autoLocated = useRef(false);
  const formBeforeEdit = useRef(null);
  const positionChosenByUser = useRef(false);
  const { user } = useAuth();
  async function load() {
    const { data } = await supabase.from('venues').select('*').order('created_at', { ascending: false });
    setVenues(data || []);
  }
  useEffect(() => {
    load();
    if (!autoLocated.current) {
      autoLocated.current = true;
      locate();
    }
  }, []);
  async function save(event) {
    event.preventDefault();
    if (form.lat == null || form.lng == null) return setMessage('Click the map to choose a venue location.');
    const venue = { name: form.name, lat: form.lat, lng: form.lng, radius_m: Number(form.radius_m) };
    const request = editingId
      ? supabase.from('venues').update(venue).eq('id', editingId)
      : supabase.from('venues').insert({ ...venue, created_by: user.id });
    const { error } = await request;
    if (error) setMessage(error.message);
    else {
      setMessage(editingId ? 'Venue updated.' : 'Venue created.');
      setEditingId(null);
      formBeforeEdit.current = null;
      positionChosenByUser.current = true;
      setForm({ name: '', lat: null, lng: null, radius_m: 100 });
      setLocationAccuracy(null);
      load();
    }
  }
  function edit(venue) {
    formBeforeEdit.current = {
      form,
      locationAccuracy,
      message,
      mapReady,
      positionChosenByUser: positionChosenByUser.current,
    };
    positionChosenByUser.current = true;
    setEditingId(venue.id);
    setForm({ name: venue.name, lat: venue.lat, lng: venue.lng, radius_m: venue.radius_m });
    setLocationAccuracy(null);
    setMessage('');
    setMapReady(true);
    document.getElementById('venue-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function cancelEdit() {
    const previous = formBeforeEdit.current;
    setEditingId(null);
    formBeforeEdit.current = null;
    setForm(previous?.form || { name: '', lat: null, lng: null, radius_m: 100 });
    setLocationAccuracy(previous?.locationAccuracy ?? null);
    setMessage(previous?.message ?? '');
    setMapReady(previous?.mapReady ?? mapReady);
    positionChosenByUser.current = previous?.positionChosenByUser ?? false;
  }
  async function remove(id) {
    setDeleteMessage('');
    const venue = venues.find((item) => item.id === id);
    const { data: linkedSessions, error: lookupError } = await supabase.from('sessions').select('title').eq('venue_id', id);
    if (lookupError) {
      setDeleteMessage(`Could not check whether ${venue?.name || 'this venue'} is in use: ${lookupError.message}`);
      return;
    }
    if (linkedSessions.length > 0) {
      const sessionNames = linkedSessions.map((session) => session.title).join(', ');
      setDeleteMessage(`${venue?.name || 'This venue'} is still used by ${linkedSessions.length} session${linkedSessions.length === 1 ? '' : 's'}: ${sessionNames}. Reassign those sessions first; this protects their attendance history.`);
      return;
    }
    if (!window.confirm(`Delete "${venue?.name || 'this venue'}"?`)) return;
    const { error } = await supabase.from('venues').delete().eq('id', id);
    if (error) {
      setDeleteMessage(error.code === '23503'
        ? 'This venue became linked to a session before it could be deleted. Reassign that session first.'
        : error.message);
    }
    else {
      if (editingId === id) cancelEdit();
      setDeleteMessage('');
      load();
    }
  }
  function locate() {
    if (!navigator.geolocation) {
      setMessage('This browser does not support location access.');
      return;
    }
    setMapReady(false);
    setLocating(true);
    setMessage('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (!positionChosenByUser.current) {
          setForm((current) => ({ ...current, lat: pos.coords.latitude, lng: pos.coords.longitude }));
          setLocationAccuracy(pos.coords.accuracy);
          setMessage(`Your current GPS location is on the map (about ${Math.round(pos.coords.accuracy)} m accuracy).`);
        }
        setLocating(false);
        setMapReady(true);
      },
      (error) => {
        const errorMessage = error.code === 1
          ? 'Location permission denied. Allow location access in your browser settings.'
          : error.code === 3
            ? 'Location timed out. Move outdoors and try again.'
            : 'Could not read your location. Check your device location settings.';
        setMessage(errorMessage);
        setLocating(false);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 }
    );
  }
  return (
    <div className="admin-grid">
      <header className="admin-section-intro full-width">
        <div><p className="eyebrow">Campus locations</p><h2>Venue management</h2><p className="muted">Define the approved campus locations and attendance boundary for each venue.</p></div>
        <span className="admin-section-count">{venues.length.toLocaleString()} {venues.length === 1 ? 'venue' : 'venues'}</span>
      </header>
      <form id="venue-form" className="panel form-stack admin-form-panel" onSubmit={save}>
        <div className="admin-panel-heading"><span className="admin-panel-index">01</span><div><h2>{editingId ? 'Edit venue' : 'New venue'}</h2><p>{editingId ? 'Update its name, map position, or attendance boundary.' : 'Configure a name, map position, and geofence radius.'}</p></div></div>
        <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
        <label>Radius: {form.radius_m} m<input type="range" min="20" max="1000" step="10" value={form.radius_m} onChange={(e) => setForm({ ...form, radius_m: e.target.value })} /></label>
        <button type="button" className="secondary" onClick={() => { positionChosenByUser.current = false; locate(); }} disabled={locating}>
          {locating ? 'Getting current GPS location...' : 'Use my current GPS location'}
        </button>
        {form.lat != null && form.lng != null && <p className="muted">{form.lat.toFixed(6)}, {form.lng.toFixed(6)}</p>}
        {message && (
          <p className={`alert ${locationAccuracy != null && locationAccuracy > Number(form.radius_m) ? 'warning' : ''}`}>
            {message}
          </p>
        )}
        {deleteMessage && <div className="alert warning venue-delete-message"><p>{deleteMessage}</p><Link to="/admin/sessions">Manage sessions</Link></div>}
        <button className="primary" type="submit">{editingId ? 'Save changes' : 'Create venue'}</button>
        {editingId && <button className="secondary" type="button" onClick={cancelEdit}>Cancel editing</button>}
      </form>
      <div className="panel map-panel admin-map-panel"><div className="admin-panel-heading"><span className="admin-panel-index">02</span><div><h2>Location preview</h2><p>{mapReady ? 'Search for a place or click the map to set the venue pin.' : 'The map will center on your device after location access is available.'}</p></div></div>{mapReady ? <Suspense fallback={<div className="map-loading">Loading map...</div>}><MapPicker lat={form.lat} lng={form.lng} radius={Number(form.radius_m)} accuracy={locationAccuracy} searchable onPick={(lat, lng) => { positionChosenByUser.current = true; setForm((current) => ({ ...current, lat, lng })); setLocationAccuracy(null); setMessage(''); }} /></Suspense> : <div className="map-loading gps-map-loading"><p>{locating ? 'Requesting your device location to center the map…' : 'Your location is needed to choose a venue on the map. Check browser permissions, then retry.'}</p>{!locating && <button className="secondary" type="button" onClick={() => { positionChosenByUser.current = false; locate(); }}>Retry current location</button>}</div>}</div>
      <div className="panel full-width admin-list-panel"><div className="admin-list-heading"><div><p className="eyebrow">Configured locations</p><h2>Venues</h2></div><span>{venues.length} total</span></div>{venues.length === 0 ? <div className="admin-empty compact"><strong>No venues yet</strong><p>Create a venue to make attendance sessions available.</p></div> : venues.map((venue) => <div className="list-row admin-entity-row" key={venue.id}><span className="entity-mark"><KpiIcon name="venues" /></span><div className="entity-copy"><strong>{venue.name}</strong><p>Attendance boundary · {venue.radius_m} m radius</p></div><span className="entity-state">Configured</span><div className="row-actions"><button className="secondary" type="button" onClick={() => edit(venue)}>Edit</button><button className="danger" type="button" onClick={() => remove(venue.id)}>Delete</button></div></div>)}</div>
    </div>
  );
}

function toDateTimeInput(value) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

export function SessionsPage() {
  const [venues, setVenues] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [form, setForm] = useState({ title: '', venue_id: '', starts_at: '', ends_at: '', late_after: '', is_active: true });
  const [message, setMessage] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [challenge, setChallenge] = useState(null);
  const [challengeNow, setChallengeNow] = useState(Date.now());
  const [challengeLoading, setChallengeLoading] = useState('');
  async function load() {
    const [venueResult, sessionResult] = await Promise.all([
      supabase.from('venues').select('id,name,radius_m,lat,lng').order('name'),
      supabase.from('sessions').select('*,venues(name,radius_m)').order('starts_at', { ascending: false }),
    ]);
    setVenues(venueResult.data || []);
    setSessions(sessionResult.data || []);
  }
  useEffect(() => { load(); }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setChallengeNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  async function issueChallenge(session) {
    setChallengeLoading(session.id);
    setMessage('');
    const { data, error } = await supabase.rpc('issue_attendance_challenge', { p_session_id: session.id });
    setChallengeLoading('');
    if (error) {
      setMessage(error.message.includes('SESSION_NOT_OPEN')
        ? 'Check-in QR codes can only be generated while the session is open.'
        : error.message);
      return;
    }
    if (!data?.token || !data?.expires_at) {
      setMessage('The server did not return a valid check-in challenge. Please try again.');
      return;
    }
    setChallenge({ sessionId: session.id, token: data.token, expiresAt: data.expires_at });
    setChallengeNow(Date.now());
  }
  async function save(event) {
    event.preventDefault();
    if (new Date(form.ends_at) <= new Date(form.starts_at)) return setMessage('End time must be after start time.');
    const payload = {
      title: form.title,
      venue_id: form.venue_id,
      starts_at: new Date(form.starts_at).toISOString(),
      ends_at: new Date(form.ends_at).toISOString(),
      late_after: form.late_after ? new Date(form.late_after).toISOString() : null,
      is_active: form.is_active,
    };
    const request = editingId
      ? supabase.from('sessions').update(payload).eq('id', editingId)
      : supabase.from('sessions').insert(payload);
    const { error } = await request;
    if (error) setMessage(error.message);
    else {
      setMessage(editingId ? 'Session updated.' : 'Session created.');
      setEditingId(null);
      setForm({ title: '', venue_id: '', starts_at: '', ends_at: '', late_after: '', is_active: true });
      load();
    }
  }
  function edit(session) {
    setEditingId(session.id);
    setForm({
      title: session.title,
      venue_id: session.venue_id,
      starts_at: toDateTimeInput(session.starts_at),
      ends_at: toDateTimeInput(session.ends_at),
      late_after: toDateTimeInput(session.late_after),
      is_active: session.is_active,
    });
    setMessage('');
    document.getElementById('session-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function cancelEdit() {
    setEditingId(null);
    setForm({ title: '', venue_id: '', starts_at: '', ends_at: '', late_after: '', is_active: true });
    setMessage('');
  }
  async function toggle(session) {
    const { error } = await supabase.from('sessions').update({ is_active: !session.is_active }).eq('id', session.id);
    if (error) setMessage(error.message);
    else load();
  }
  async function remove(id) {
    if (!window.confirm('Delete this session?')) return;
    const { error } = await supabase.from('sessions').delete().eq('id', id);
    if (error) setMessage(error.message);
    else load();
  }
  return (
    <div className="admin-grid">
      <header className="admin-section-intro full-width">
        <div><p className="eyebrow">Attendance operations</p><h2>Session management</h2><p className="muted">Schedule attendance windows at configured venues and control whether they are active.</p></div>
        <span className="admin-section-count">{sessions.length.toLocaleString()} {sessions.length === 1 ? 'session' : 'sessions'}</span>
      </header>
      <form id="session-form" className="panel form-stack admin-form-panel" onSubmit={save}>
        <div className="admin-panel-heading"><span className="admin-panel-index">01</span><div><h2>{editingId ? 'Edit session' : 'Schedule a session'}</h2><p>{editingId ? 'Update this attendance window and save your changes.' : 'Set a venue, start and end time, and late threshold.'}</p></div></div>
        <label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
        <label>Venue<select value={form.venue_id} onChange={(e) => setForm({ ...form, venue_id: e.target.value })} required><option value="">Select venue</option>{venues.map((venue) => <option key={venue.id} value={venue.id}>{venue.name} · {venue.radius_m} m radius · {venue.lat.toFixed(5)}, {venue.lng.toFixed(5)}</option>)}</select></label>
        <label>Starts at<input type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} required /></label>
        <label>Ends at<input type="datetime-local" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} required /></label>
        <label>Late after (optional)<input type="datetime-local" value={form.late_after} onChange={(e) => setForm({ ...form, late_after: e.target.value })} /></label>
        <label className="checkbox-row"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Active</label>
        {message && <p className="alert">{message}</p>}
        <button className="primary" type="submit">{editingId ? 'Save changes' : 'Create session'}</button>
        {editingId && <button className="secondary" type="button" onClick={cancelEdit}>Cancel editing</button>}
      </form>
      <div className="panel admin-list-panel session-list-panel">
        <div className="admin-list-heading"><div><p className="eyebrow">All attendance windows</p><h2>Sessions</h2></div><span>{sessions.length} total</span></div>
        {sessions.length === 0 ? (
          <div className="admin-empty compact"><strong>No sessions scheduled</strong><p>Create a session to open an attendance window.</p></div>
        ) : sessions.map((session) => {
          const currentChallenge = challenge?.sessionId === session.id ? challenge : null;
          const remainingSeconds = currentChallenge
            ? Math.max(0, Math.ceil((new Date(currentChallenge.expiresAt).getTime() - challengeNow) / 1000))
            : 0;
          const challengeUrl = currentChallenge
            ? new URL(`/attend/${session.id}`, window.location.origin)
            : null;
          if (challengeUrl) challengeUrl.hash = new URLSearchParams({ challenge: currentChallenge.token }).toString();
          return (
            <div className="session-challenge-entry" key={session.id}>
              <div className="list-row admin-entity-row">
                <span className={`entity-mark ${session.is_active ? 'active' : ''}`}><KpiIcon name="sessions" /></span>
                <div className="entity-copy"><strong>{session.title}</strong><p>{session.venues?.name || 'Venue unavailable'} · {session.venues?.radius_m ?? '—'} m geofence · {new Date(session.starts_at).toLocaleString()} – {new Date(session.ends_at).toLocaleString()}</p></div>
                <span className={`entity-state ${session.is_active ? 'active' : ''}`}>{session.is_active ? 'Active' : 'Paused'}</span>
                <div className="row-actions">
                  <button className="secondary" type="button" onClick={() => issueChallenge(session)} disabled={!session.is_active || challengeLoading === session.id}>
                    {challengeLoading === session.id ? 'Generating...' : currentChallenge ? 'Refresh QR' : 'Check-in QR'}
                  </button>
                  <button className="secondary" type="button" onClick={() => edit(session)}>Edit</button>
                  <button className="secondary" type="button" onClick={() => toggle(session)}>{session.is_active ? 'Deactivate' : 'Activate'}</button>
                  <button className="danger" type="button" onClick={() => remove(session.id)}>Delete</button>
                </div>
              </div>
              {currentChallenge && (
                <div className="checkin-challenge-card">
                  <div className="checkin-qr-frame">
                    {remainingSeconds > 0
                      ? <QRCodeSVG value={challengeUrl.toString()} size={188} level="M" includeMargin title={`Check-in QR for ${session.title}`} />
                      : <p className="checkin-qr-expired">QR expired<br />Generate a new one</p>}
                  </div>
                  <div>
                    <p className="eyebrow">Short-lived venue challenge</p>
                    <strong>{remainingSeconds > 0 ? `Expires in ${remainingSeconds} sec` : 'QR challenge expired'}</strong>
                    <p>Students scan this code with their phone camera while the attendance window is open. It expires after two minutes.</p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function StudentsPage() {
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState('all');
  const [department, setDepartment] = useState('');
  const [section, setSection] = useState('');
  const [page, setPage] = useState(0);
  const pageSize = 25;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(0);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const filterOptionsQuery = useQuery({
    queryKey: ['admin-student-filter-options'],
    enabled: Boolean(supabase),
    staleTime: 30000,
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles')
        .select('college_department,section')
        .eq('role', 'user')
        .limit(1000);
      if (error) throw error;
      return data || [];
    },
  });
  const filterProfiles = filterOptionsQuery.data || [];
  const departments = [...new Set(filterProfiles.map((profile) => profile.college_department).filter(Boolean))].sort();
  const sections = [...new Set(filterProfiles
    .filter((profile) => profile.college_department === department && profile.section)
    .map((profile) => profile.section))].sort();

  const studentsQuery = useQuery({
    queryKey: ['admin-students', search, scope, department, section, page],
    enabled: Boolean(supabase),
    refetchInterval: 30000,
    queryFn: async () => {
      if (scope !== 'all' && !department) return { students: [], count: 0 };
      let query = supabase.from('profiles')
        .select('id,last_name,first_name,middle_name,full_name,student_id,year,college_department,section,created_at', { count: 'exact' })
        .eq('role', 'user');
      if (scope !== 'all') query = query.eq('college_department', department);
      if (scope === 'section' && section) query = query.eq('section', section);
      const safeSearch = search.replace(/[^\p{L}\p{N}\s'-]/gu, '');
      if (safeSearch) {
        const pattern = `%${safeSearch}%`;
        query = query.or([
          `full_name.ilike.${pattern}`,
          `first_name.ilike.${pattern}`,
          `last_name.ilike.${pattern}`,
          `middle_name.ilike.${pattern}`,
          `student_id.ilike.${pattern}`,
          `college_department.ilike.${pattern}`,
          `section.ilike.${pattern}`,
        ].join(','));
      }
      const { data, count, error } = await query
        .order('last_name', { ascending: true })
        .order('first_name', { ascending: true })
        .range(page * pageSize, (page + 1) * pageSize - 1);
      if (error) throw error;
      return { students: data || [], count: count || 0 };
    },
  });
  const students = studentsQuery.data?.students || [];
  const count = studentsQuery.data?.count || 0;
  const loading = studentsQuery.isFetching;
  const error = studentsQuery.error?.message
    || filterOptionsQuery.error?.message
    || (!supabase ? 'Supabase environment variables are not configured.' : '');
  const firstRecord = count === 0 ? 0 : page * pageSize + 1;
  const lastRecord = Math.min((page + 1) * pageSize, count);

  return (
    <section className="panel report-shell">
      <header className="report-header">
        <div>
          <p className="eyebrow">Student directory</p>
          <h2>Student management</h2>
          <p className="muted">Browse registered student profiles and find students by name, ID, department, or section.</p>
        </div>
        <span className="admin-section-count">{count.toLocaleString()} matching students</span>
      </header>
      <div className="report-filter-grid">
        <label>View by<select value={scope} onChange={(event) => { setScope(event.target.value); setDepartment(''); setSection(''); setPage(0); }}>
          <option value="all">All</option><option value="department">Department</option><option value="section">Sections</option>
        </select></label>
        {scope !== 'all' && <label>Department<select value={department} onChange={(event) => { setDepartment(event.target.value); setSection(''); setPage(0); }}>
          <option value="">Select department</option>{departments.map((value) => <option key={value} value={value}>{value}</option>)}
        </select></label>}
        {scope === 'section' && <label>Section<select value={section} onChange={(event) => { setSection(event.target.value); setPage(0); }} disabled={!department}>
          <option value="">All sections</option>{sections.map((value) => <option key={value} value={value}>{value}</option>)}
        </select></label>}
        <label>Search students<input type="search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} placeholder="Name, student ID, department, or section" /></label>
      </div>
      {error && <p className="alert error report-error">{error}</p>}
      <div className="table-wrap report-table-wrap">
        <table className="report-table">
          <thead><tr><th>Last name</th><th>First name</th><th>Middle initial</th><th>Student ID</th><th>Year</th><th>Department</th><th>Section</th><th>Registered</th></tr></thead>
          <tbody>{students.map((student) => (
            <tr key={student.id}>
              <td>{student.last_name || '-'}</td>
              <td>{student.first_name || '-'}</td>
              <td>{getMiddleInitial(student.middle_name)}</td>
              <td>{student.student_id || '-'}</td>
              <td>{student.year || '-'}</td>
              <td>{student.college_department || '-'}</td>
              <td>{student.section || '-'}</td>
              <td>{student.created_at ? new Date(student.created_at).toLocaleDateString() : '-'}</td>
            </tr>
          ))}</tbody>
        </table>
        {!loading && students.length === 0 && <div className="empty-state">No registered students match this search.</div>}
        {loading && <div className="report-loading">Updating student directory…</div>}
      </div>
      <div className="pagination report-pagination">
        <span className="report-range">Showing {firstRecord}–{lastRecord} of {count.toLocaleString()}</span>
        <button className="secondary" disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page + 1}</span>
        <button className="secondary" disabled={lastRecord >= count || loading} onClick={() => setPage(page + 1)}>Next</button>
      </div>
    </section>
  );
}

export function ReportsPage() {
  const [sessions, setSessions] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [departmentSections, setDepartmentSections] = useState([]);
  const [scope, setScope] = useState('overall');
  const [department, setDepartment] = useState('');
  const [section, setSection] = useState('');
  const [sessionId, setSessionId] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const pageSize = 25;

  const reportQueryResult = useQuery({
    queryKey: ['admin-attendance-report', sessionId, scope, department, section, statusFilter, page, pageSize],
    enabled: Boolean(supabase),
    refetchInterval: 30000,
    queryFn: async () => {
      if (scope !== 'overall' && !department) return { rows: [], count: 0 };
      let query = supabase.from('admin_attendance_report').select('*', { count: 'exact' });
      if (sessionId) query = query.eq('session_id', sessionId);
      if (scope !== 'overall' && department) query = query.eq('department', department);
      if (scope === 'section' && section) query = query.eq('section', section);
      if (statusFilter !== 'all') query = query.eq('status', statusFilter);
      const { data, count: total, error: queryError } = await query
        .order('created_at', { ascending: false })
        .range(page * pageSize, (page + 1) * pageSize - 1);
      if (queryError) throw queryError;
      return { rows: data || [], count: total || 0 };
    },
  });
  const rows = reportQueryResult.data?.rows || [];
  const count = reportQueryResult.data?.count || 0;
  const loading = reportQueryResult.isFetching;
  const reportError = reportQueryResult.error?.message
    || (!supabase ? 'Supabase environment variables are not configured.' : '');

  useEffect(() => {
    let active = true;
    Promise.all([
      supabase.from('sessions').select('id,title,venues(name)').order('starts_at', { ascending: false }),
      supabase.from('profiles').select('college_department,section').limit(1000),
    ]).then(([sessionResult, profileResult]) => {
      if (!active) return;
      const failure = sessionResult.error || profileResult.error;
      if (failure) {
        setError(failure.message);
        return;
      }
      setSessions(sessionResult.data || []);
      const profileRows = profileResult.data || [];
      setDepartments([...new Set(profileRows.map((profile) => profile.college_department).filter(Boolean))].sort());
      setDepartmentSections([...new Map(profileRows
        .filter((profile) => profile.college_department && profile.section)
        .map((profile) => [`${profile.college_department}\u0000${profile.section}`, {
          department: profile.college_department,
          section: profile.section,
        }])).values()]);
    }).catch((loadError) => {
      if (active) setError(loadError.message || 'Could not load report filters.');
    });
    return () => { active = false; };
  }, []);

  const filteredSections = [...new Set(departmentSections
    .filter((item) => item.department === department)
    .map((item) => item.section))].sort();

  function reportQuery() {
    let query = supabase.from('admin_attendance_report').select('*');
    if (sessionId) query = query.eq('session_id', sessionId);
    if (scope !== 'overall' && department) query = query.eq('department', department);
    if (scope === 'section' && section) query = query.eq('section', section);
    if (statusFilter !== 'all') query = query.eq('status', statusFilter);
    return query;
  }

  async function exportCsv() {
    try {
      const exportRows = [];
      for (let from = 0; from < count; from += 1000) {
        const { data, error: exportError } = await reportQuery()
          .order('created_at', { ascending: false })
          .range(from, from + 999);
        if (exportError) throw exportError;
        exportRows.push(...(data || []));
      }
      const csv = Papa.unparse(exportRows.map((row) => ({
        'Last name': row.last_name || '',
        'First name': row.first_name || '',
        'Middle initial': getMiddleInitial(row.middle_name),
        'Student ID': row.student_id || '',
        Year: row.year || '',
        Department: row.department || '',
        Section: row.section || '',
        Status: formatAttendanceStatus(row.status),
        Date: new Date(row.created_at).toLocaleDateString(),
        'Marked time': new Date(row.created_at).toLocaleTimeString(),
      })), { escapeFormulae: true });
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `attendance-${scope}${department ? `-${department}` : ''}${section ? `-${section}` : ''}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (exportError) {
      setError(exportError.message || 'Could not export attendance report.');
    }
  }

  const firstRecord = count === 0 ? 0 : page * pageSize + 1;
  const lastRecord = Math.min((page + 1) * pageSize, count);

  return (
    <section className="panel report-shell">
      <div className="report-header">
        <div><p className="eyebrow">Attendance insights</p><h2>Student attendance report</h2><p className="muted">Filter records by department or section and export the selected results.</p></div>
        <button className="primary export-button" onClick={exportCsv} disabled={loading || count === 0}>Export CSV</button>
      </div>
      <div className="report-summary">
        <div><span className="report-count-label">Matching records</span><strong aria-live="polite">{loading ? '…' : count.toLocaleString()}</strong></div>
        <span className="live-indicator"><i />Auto-refresh · 30 sec</span>
      </div>
      <div className="report-filter-grid">
        <label>View by<select value={scope} onChange={(event) => { setScope(event.target.value); setDepartment(''); setSection(''); setPage(0); }}>
          <option value="overall">Overall</option><option value="department">Department</option><option value="section">Section</option>
        </select></label>
        {scope !== 'overall' && <label>Department<select value={department} onChange={(event) => { setDepartment(event.target.value); setSection(''); setPage(0); }}>
          <option value="">Select department</option>{departments.map((value) => <option key={value} value={value}>{value}</option>)}
        </select></label>}
        {scope === 'section' && <label>Section<select value={section} onChange={(event) => { setSection(event.target.value); setPage(0); }} disabled={!department}>
          <option value="">All sections</option>{filteredSections.map((value) => <option key={value} value={value}>{value}</option>)}
        </select></label>}
        <label>Session<select value={sessionId} onChange={(event) => { setSessionId(event.target.value); setPage(0); }}>
          <option value="">All sessions</option>{sessions.map((session) => <option key={session.id} value={session.id}>{session.title} · {session.venues?.name || 'Venue'}</option>)}
        </select></label>
        <label>Status<select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(0); }}>
          <option value="all">All statuses</option><option value="present">Present</option><option value="late">Late</option>
        </select></label>
      </div>
      {(error || reportError) && <p className="alert error report-error">{error || reportError}</p>}
      <div className="table-wrap report-table-wrap">
        <table className="report-table"><thead><tr><th>Last name</th><th>First name</th><th>Middle initial</th><th>Student ID</th><th>Year</th><th>Department</th><th>Section</th><th>Date</th><th>Marked time</th><th>Status</th></tr></thead>
          <tbody>{rows.map((row) => (
            <tr key={row.attendance_id}>
              <td>{row.last_name || '-'}</td><td>{row.first_name || '-'}</td><td>{getMiddleInitial(row.middle_name)}</td>
              <td>{row.student_id || '-'}</td><td>{row.year || '-'}</td><td>{row.department || '-'}</td><td>{row.section || '-'}</td>
              <td>{new Date(row.created_at).toLocaleDateString()}</td><td>{new Date(row.created_at).toLocaleTimeString()}</td>
              <td><span className={`report-status ${row.status === 'late' ? 'late' : 'present'}`}>{formatAttendanceStatus(row.status)}</span></td>
            </tr>
          ))}</tbody>
        </table>
        {!loading && rows.length === 0 && <div className="empty-state">No attendance records match these filters.</div>}
        {loading && <div className="report-loading">Updating attendance report…</div>}
      </div>
      <div className="pagination report-pagination">
        <span className="report-range">Showing {firstRecord}–{lastRecord} of {count.toLocaleString()}</span>
        <button className="secondary" disabled={page === 0 || loading} onClick={() => setPage(page - 1)}>Previous</button>
        <span>Page {page + 1}</span>
        <button className="secondary" disabled={lastRecord >= count || loading} onClick={() => setPage(page + 1)}>Next</button>
      </div>
    </section>
  );
}

function getMiddleInitial(value) {
  const initial = Array.from(value?.trim() || '')[0];
  return initial ? `${initial.toLocaleUpperCase()}.` : '-';
}

function formatAttendanceStatus(status) {
  return status === 'late' ? 'Late' : 'Present';
}
