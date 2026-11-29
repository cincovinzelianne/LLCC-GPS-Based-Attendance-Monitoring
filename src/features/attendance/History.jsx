import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

export default function History() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!supabase) return setLoading(false);
    supabase.from('attendance').select('id,status,created_at,distance_m,accuracy_m,sessions(title,venues(name))').order('created_at', { ascending: false })
      .then(({ data }) => { setRows(data || []); setLoading(false); });
  }, []);
  if (loading) return <div className="page-status">Loading history...</div>;
  return (
    <div className="page">
      <div className="page-heading"><div><p className="eyebrow">My records</p><h1>Attendance history</h1></div></div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Session</th><th>Venue</th><th>Status</th><th>Distance</th><th>Accuracy</th><th>Marked</th></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.sessions?.title}</td><td>{row.sessions?.venues?.name}</td><td><span className="badge">{row.status}</span></td>
                <td>{Math.round(row.distance_m)} m</td><td>{row.accuracy_m == null ? '-' : `${Math.round(row.accuracy_m)} m`}</td>
                <td>{new Date(row.created_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <div className="empty-state">No attendance records yet.</div>}
      </div>
    </div>
  );
}
