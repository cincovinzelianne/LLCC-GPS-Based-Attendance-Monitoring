import { lazy, Suspense } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './app/AuthContext';
import { ProtectedRoute } from './app/guards';
import Layout from './components/Layout';
import { Login, Signup, ForgotPassword, ResetPassword } from './features/auth/AuthPages';
import ProfilePage from './features/profile/ProfilePage';
import Dashboard from './features/attendance/Dashboard';
import History from './features/attendance/History';
import AttendancePage from './features/attendance/AttendancePage';
import { AdminLayout, AdminOverview, StudentsPage, VenuesPage, SessionsPage, ReportsPage } from './features/admin/AdminPages';
import { queryClient } from './lib/queryClient';

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route element={<ProtectedRoute />}>
              <Route element={<Layout />}>
                <Route path="/profile" element={<ProfilePage />} />
                <Route element={<ProtectedRoute userOnly />}>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/attend/:sessionId" element={<AttendancePage />} />
                  <Route path="/history" element={<History />} />
                </Route>
                <Route element={<ProtectedRoute admin />}>
                  <Route path="/admin" element={<AdminLayout />}>
                    <Route index element={<AdminOverview />} />
                    <Route path="students" element={<StudentsPage />} />
                    <Route path="venues" element={<VenuesPage />} />
                    <Route path="sessions" element={<SessionsPage />} />
                    <Route path="attendance" element={<ReportsPage />} />
                  </Route>
                </Route>
              </Route>
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
