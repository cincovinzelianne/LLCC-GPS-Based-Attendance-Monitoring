import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from './AuthContext';

export function ProtectedRoute({ admin = false }) {
  const { user, profile, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="page-status">Loading...</div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (admin && profile?.role !== 'admin') return <Navigate to="/" replace />;
  return <Outlet />;
}
