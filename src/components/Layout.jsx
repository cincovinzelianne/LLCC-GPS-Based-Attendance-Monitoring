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
          <button className="link-button" onClick={logout}>Log out</button>
        </nav>
      </header>
      <main><Outlet /></main>
    </div>
  );
}
