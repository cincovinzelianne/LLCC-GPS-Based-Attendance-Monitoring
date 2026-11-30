import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../app/AuthContext';
import llccLogo from '../assets/llcc.jpg';

export default function Layout() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  async function logout() {
    await supabase?.auth.signOut();
    navigate('/login');
  }
  return (
    <div className={`app-shell${profile?.role === 'admin' ? ' admin-shell' : ' student-shell'}`}>
      <header className="topbar">
        <NavLink className="brand" to="/"><img src={llccLogo} alt="" />GPS Attendance</NavLink>
        <nav>
          {profile?.role === 'admin'
            ? <NavLink to="/admin">Admin console</NavLink>
            : <>
                <NavLink to="/">Dashboard</NavLink>
                <NavLink to="/history">History</NavLink>
              </>}
          <NavLink className="profile-nav-link" to="/profile" aria-label="Manage profile" title="Manage profile">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="8" r="3.25" />
              <path d="M5 20a7 7 0 0 1 14 0" />
            </svg>
            <span>Profile</span>
          </NavLink>
          <button className="link-button" onClick={logout}>Log out</button>
        </nav>
      </header>
      <main><Outlet /></main>
    </div>
  );
}
