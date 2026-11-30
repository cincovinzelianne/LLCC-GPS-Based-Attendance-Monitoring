import { useEffect, useState, lazy, Suspense } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import Papa from 'papaparse';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../app/AuthContext';

const MapPicker = lazy(() => import('../../components/MapPicker'));

export function AdminLayout() {
  return (
    <div className="page admin-page">
      <div className="page-heading"><div><p className="eyebrow">Administration</p><h1>Admin console</h1></div></div>
      <nav className="admin-tabs"><NavLink end to="/admin">Overview</NavLink><NavLink to="/admin/venues">Venues</NavLink><NavLink to="/admin/sessions">Sessions</NavLink><NavLink to="/admin/attendance">Reports</NavLink></nav>
      <Outlet />
    </div>
  );
}

export function AdminOverview() {
  const [summary, setSummary] = useState({ users: 0, venues: 0, sessions: 0, attendanceToday: 0 });
  const [upcomingSessions, setUpcomingSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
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
    Promise.all([
      supabase.from('profiles').select('id', { count: 'exact', head: true }),
      supabase.from('venues').select('id', { count: 'exact', head: true }),
      supabase.from('sessions').select('id', { count: 'exact', head: true }),
      supabase.from('attendance').select('id', { count: 'exact', head: true }).gte('created_at', todayStart.toISOString()).lt('created_at', tomorrow.toISOString()),
      supabase.from('sessions').select('id,title,starts_at,ends_at,venues(name)').eq('is_active', true).gte('ends_at', now.toISOString()).order('starts_at').limit(5),
    ]).then(([users, venues, sessions, attendance, upcoming]) => {
      const failure = [users, venues, sessions, attendance, upcoming].find((result) => result.error);
      if (failure) {
        setError(failure.error.message);
        return;
      }
      setSummary({
        users: users.count || 0,
        venues: venues.count || 0,
        sessions: sessions.count || 0,
        attendanceToday: attendance.count || 0,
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
        <article className="card metric-card"><span>Registered users</span><strong>{summary.users}</strong></article>
        <article className="card metric-card"><span>Venues</span><strong>{summary.venues}</strong></article>
        <article className="card metric-card"><span>Sessions</span><strong>{summary.sessions}</strong></article>
        <article className="card metric-card"><span>Attendance today</span><strong>{summary.attendanceToday}</strong></article>
      </div>
      <div className="admin-overview-grid">
        <section className="panel">
          <div className="section-heading"><div><p className="eyebrow">Schedule</p><h2>Upcoming sessions</h2></div><Link to="/admin/sessions">Manage sessions</Link></div>
          {upcomingSessions.length === 0
            ? <p className="muted">No upcoming active sessions.</p>
            : upcomingSessions.map((session) => (
              <article className="overview-session" key={session.id}>
                <span className="status-dot live" />
                <div><strong>{session.title}</strong><p className="muted">{session.venues?.name || 'Venue unavailable'}</p></div>
                <time dateTime={session.starts_at}>{new Date(session.starts_at).toLocaleString()}</time>
              </article>
            ))}
        </section>
        <section className="panel admin-quick-actions">
          <p className="eyebrow">Quick actions</p>
          <h2>Manage attendance</h2>
          <Link className="secondary" to="/admin/venues">Create a venue</Link>
          <Link className="secondary" to="/admin/sessions">Schedule a session</Link>
          <Link className="secondary" to="/admin/attendance">View attendance reports</Link>
        </section>
      </div>
    </div>
  );
}

export function VenuesPage() {
  const [venues, setVenues] = useState([]);
  const [form, setForm] = useState({ name: '', lat: null, lng: null, radius_m: 100 });
  const [message, setMessage] = useState('');
  const [locationAccuracy, setLocationAccuracy] = useState(null);
  const [locating, setLocating] = useState(false);
  const { user } = useAuth();
  async function load() {
    const { data } = await supabase.from('venues').select('*').order('created_at', { ascending: false });
    setVenues(data || []);
  }
  useEffect(() => { load(); }, []);
  async function save(event) {
    event.preventDefault();
    if (form.lat == null || form.lng == null) return setMessage('Click the map to choose a venue location.');
    const { error } = await supabase.from('venues').insert({ name: form.name, lat: form.lat, lng: form.lng, radius_m: Number(form.radius_m), created_by: user.id });
    if (error) setMessage(error.message);
    else {
      setMessage('Venue created.');
      setForm({ name: '', lat: null, lng: null, radius_m: 100 });
      setLocationAccuracy(null);
      load();
    }
  }
  async function remove(id) {
    if (!window.confirm('Delete this venue?')) return;
    const { error } = await supabase.from('venues').delete().eq('id', id);
    if (error) setMessage(error.message);
    else load();
  }
  function locate() {
    if (!navigator.geolocation) {
      setMessage('This browser does not support location access.');
      return;
    }
    setLocating(true);
    setMessage('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((current) => ({ ...current, lat: pos.coords.latitude, lng: pos.coords.longitude }));
        setLocationAccuracy(pos.coords.accuracy);
        setMessage(`Current location shown on the map. GPS accuracy: about ${Math.round(pos.coords.accuracy)} m.`);
        setLocating(false);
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
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 }
    );
  }
  return (
    <div className="admin-grid">
      <form className="panel form-stack" onSubmit={save}>
        <h2>New venue</h2>
        <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
        <label>Radius: {form.radius_m} m<input type="range" min="20" max="1000" step="10" value={form.radius_m} onChange={(e) => setForm({ ...form, radius_m: e.target.value })} /></label>
        <button type="button" className="secondary" onClick={locate} disabled={locating}>
          {locating ? 'Getting current location...' : 'Use my current location'}
        </button>
        {form.lat != null && form.lng != null && <p className="muted">{form.lat.toFixed(6)}, {form.lng.toFixed(6)}</p>}
        {message && (
          <p className={`alert ${locationAccuracy != null && locationAccuracy > Number(form.radius_m) ? 'warning' : ''}`}>
            {message}
          </p>
        )}
        <button className="primary" type="submit">Create venue</button>
      </form>
      <div className="panel map-panel"><Suspense fallback={<div className="map-loading">Loading map...</div>}><MapPicker lat={form.lat} lng={form.lng} radius={Number(form.radius_m)} accuracy={locationAccuracy} onPick={(lat, lng) => { setForm((current) => ({ ...current, lat, lng })); setLocationAccuracy(null); setMessage(''); }} /></Suspense></div>
      <div className="panel full-width"><h2>Venues</h2>{venues.map((venue) => <div className="list-row" key={venue.id}><div><strong>{venue.name}</strong><p className="muted">{venue.radius_m} m radius</p></div><button className="danger" onClick={() => remove(venue.id)}>Delete</button></div>)}</div>
    </div>
  );
}

export function SessionsPage() {
  const [venues, setVenues] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [form, setForm] = useState({ title: '', venue_id: '', starts_at: '', ends_at: '', late_after: '', is_active: true });
  const [message, setMessage] = useState('');
  async function load() {
    const [venueResult, sessionResult] = await Promise.all([
      supabase.from('venues').select('id,name').order('name'),
      supabase.from('sessions').select('*,venues(name)').order('starts_at', { ascending: false }),
    ]);
    setVenues(venueResult.data || []);
    setSessions(sessionResult.data || []);
  }
  useEffect(() => { load(); }, []);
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
    const { error } = await supabase.from('sessions').insert(payload);
    if (error) setMessage(error.message);
    else { setMessage('Session created.'); setForm({ title: '', venue_id: '', starts_at: '', ends_at: '', late_after: '', is_active: true }); load(); }
  }
  async function toggle(session) {
    await supabase.from('sessions').update({ is_active: !session.is_active }).eq('id', session.id);
    load();
  }
  async function remove(id) {
    if (!window.confirm('Delete this session?')) return;
    const { error } = await supabase.from('sessions').delete().eq('id', id);
    if (error) setMessage(error.message);
    else load();
  }
  return (
    <div className="admin-grid">
      <form className="panel form-stack" onSubmit={save}>
        <h2>New session</h2>
        <label>Title<input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required /></label>
        <label>Venue<select value={form.venue_id} onChange={(e) => setForm({ ...form, venue_id: e.target.value })} required><option value="">Select venue</option>{venues.map((venue) => <option key={venue.id} value={venue.id}>{venue.name}</option>)}</select></label>
        <label>Starts at<input type="datetime-local" value={form.starts_at} onChange={(e) => setForm({ ...form, starts_at: e.target.value })} required /></label>
        <label>Ends at<input type="datetime-local" value={form.ends_at} onChange={(e) => setForm({ ...form, ends_at: e.target.value })} required /></label>
        <label>Late after (optional)<input type="datetime-local" value={form.late_after} onChange={(e) => setForm({ ...form, late_after: e.target.value })} /></label>
        <label className="checkbox-row"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Active</label>
        {message && <p className="alert">{message}</p>}
        <button className="primary" type="submit">Create session</button>
      </form>
      <div className="panel full-width"><h2>Sessions</h2>{sessions.map((session) => <div className="list-row" key={session.id}><div><strong>{session.title}</strong><p className="muted">{session.venues?.name} - {new Date(session.starts_at).toLocaleString()} to {new Date(session.ends_at).toLocaleString()}</p></div><div className="row-actions"><button className="secondary" onClick={() => toggle(session)}>{session.is_active ? 'Deactivate' : 'Activate'}</button><button className="danger" onClick={() => remove(session.id)}>Delete</button></div></div>)}</div>
    </div>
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
  const [rows, setRows] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [realtimeStatus, setRealtimeStatus] = useState('Connecting live updates...');
  const pageSize = 25;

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

  useEffect(() => {
    if (!supabase) {
      setError('Supabase environment variables are not configured.');
      setLoading(false);
      return;
    }

    let active = true;
    const from = page * pageSize;
    async function loadRows() {
      setLoading(true);
      setError('');
      if (scope !== 'overall' && !department) {
        setRows([]);
        setCount(0);
        setLoading(false);
        return;
      }
      let query = supabase.from('admin_attendance_report').select('*', { count: 'exact' });
      if (sessionId) query = query.eq('session_id', sessionId);
      if (scope !== 'overall' && department) query = query.eq('department', department);
      if (scope === 'section' && section) query = query.eq('section', section);
      const { data, count: total, error: queryError } = await query
        .order('created_at', { ascending: false })
        .range(from, from + pageSize - 1);
      if (!active) return;
      if (queryError) {
        setRows([]);
        setCount(0);
        setError(queryError.message);
      } else {
        setRows(data || []);
        setCount(total || 0);
      }
      setLoading(false);
    }
    loadRows().catch((loadError) => {
      if (active) {
        setError(loadError.message || 'Could not load attendance report.');
        setLoading(false);
      }
    });
    return () => { active = false; };
  }, [sessionId, scope, department, section, page, pageSize, refreshKey]);

  useEffect(() => {
    if (!supabase) return undefined;
    const channel = supabase.channel('admin-attendance-report')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'attendance' }, () => {
        setRefreshKey((key) => key + 1);
      })
      .subscribe((status) => {
        setRealtimeStatus(status === 'SUBSCRIBED'
          ? 'Live updates on'
          : status === 'CHANNEL_ERROR' || status === 'TIMED_OUT'
            ? 'Auto-refreshing every 30 seconds'
            : 'Connecting live updates...');
      });
    const refreshTimer = window.setInterval(() => setRefreshKey((key) => key + 1), 30000);
    return () => {
      window.clearInterval(refreshTimer);
      supabase.removeChannel(channel);
    };
  }, []);

  const filteredSections = [...new Set(departmentSections
    .filter((item) => item.department === department)
    .map((item) => item.section))].sort();

  function reportQuery() {
    let query = supabase.from('admin_attendance_report').select('*');
    if (sessionId) query = query.eq('session_id', sessionId);
    if (scope !== 'overall' && department) query = query.eq('department', department);
    if (scope === 'section' && section) query = query.eq('section', section);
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
        Date: new Date(row.created_at).toLocaleDateString(),
        'Marked time': new Date(row.created_at).toLocaleTimeString(),
      })));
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
        <span className="live-indicator"><i />{realtimeStatus}</span>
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
      </div>
      {error && <p className="alert error report-error">{error}</p>}
      <div className="table-wrap report-table-wrap">
        <table className="report-table"><thead><tr><th>Last name</th><th>First name</th><th>Middle initial</th><th>Student ID</th><th>Year</th><th>Department</th><th>Section</th><th>Date</th><th>Marked time</th></tr></thead>
          <tbody>{rows.map((row) => (
            <tr key={row.attendance_id}>
              <td>{row.last_name || '-'}</td><td>{row.first_name || '-'}</td><td>{getMiddleInitial(row.middle_name)}</td>
              <td>{row.student_id || '-'}</td><td>{row.year || '-'}</td><td>{row.department || '-'}</td><td>{row.section || '-'}</td>
              <td>{new Date(row.created_at).toLocaleDateString()}</td><td>{new Date(row.created_at).toLocaleTimeString()}</td>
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
