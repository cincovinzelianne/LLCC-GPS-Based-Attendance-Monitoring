import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

export function ProtectedRoute({ admin = false, userOnly = false }) {
  const { user, profile, profileError, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="page-status">Loading...</div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (userOnly && profile?.role === 'admin') return <Navigate to="/admin" replace />;
  if (admin && profile?.role !== 'admin') {
    return (
      <main className="access-page">
        <section className="panel access-panel">
          <p className="eyebrow">Admin access</p>
          <h1>{profileError ? 'Profile could not be loaded' : 'Admin role required'}</h1>
          <p>
            {profileError
              ? 'We could not verify your account role. Check that your profile exists and the database migrations are applied.'
              : 'This account does not currently have the admin role. Ask an existing administrator to grant access, then sign out and back in.'}
          </p>
          {profileError && <p className="alert error">{profileError}</p>}
          <Link className="secondary" to="/">Return to dashboard</Link>
        </section>
      </main>
    );
  }
  return <Outlet />;
}
