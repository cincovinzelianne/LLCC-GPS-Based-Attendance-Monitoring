import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useAuth } from '../app/AuthContext';
import llccLogo from '../assets/llcc.jpg';

export default function Layout() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const headerRef = useRef(null);
  const menuToggleRef = useRef(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const closeOnOutsideClick = (event) => {
      if (!headerRef.current?.contains(event.target)) setMenuOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuToggleRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [menuOpen]);

  async function logout() {
    setMenuOpen(false);
    await supabase?.auth.signOut();
    navigate('/login');
  }
  return (
    <div className={`app-shell${profile?.role === 'admin' ? ' admin-shell' : ' student-shell'}`}>
      <header className="topbar" ref={headerRef}>
        <NavLink className="brand" to="/"><img src={llccLogo} alt="" />GPS Attendance</NavLink>
        <button
          ref={menuToggleRef}
          className={`mobile-menu-toggle${menuOpen ? ' is-open' : ''}`}
          type="button"
          aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={menuOpen}
          aria-controls="primary-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span className="mobile-menu-icon" aria-hidden="true"><i /><i /><i /></span>
          <span>{menuOpen ? 'Close' : 'Menu'}</span>
        </button>
        <nav id="primary-navigation" className={menuOpen ? 'is-open' : ''} aria-label="Primary navigation">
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
