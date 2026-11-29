import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';

function AuthCard({ title, children }) {
  return <div className="auth-layout"><section className="auth-card"><h1>{title}</h1>{children}</section></div>;
}

export function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();
  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!supabase) return setError('Supabase environment variables are not configured.');
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    if (signInError) setError(signInError.message);
    else navigate('/');
  }
  return (
    <AuthCard title="Welcome back">
      <form onSubmit={submit} className="form-stack">
        <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {error && <p className="alert error">{error}</p>}
        <button className="primary" type="submit">Log in</button>
      </form>
      <p className="auth-links"><Link to="/signup">Create account</Link><Link to="/forgot-password">Forgot password?</Link></p>
    </AuthCard>
  );
}

export function Signup() {
  const [form, setForm] = useState({ fullName: '', studentId: '', email: '', password: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!supabase) return setError('Supabase environment variables are not configured.');
    const { error: signUpError } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: { data: { full_name: form.fullName, student_id: form.studentId } },
    });
    if (signUpError) setError(signUpError.message);
    else setMessage('Account created. Check your email if confirmation is enabled, then log in.');
  }
  function update(field, value) { setForm((current) => ({ ...current, [field]: value })); }
  return (
    <AuthCard title="Create account">
      <form onSubmit={submit} className="form-stack">
        <label>Full name<input value={form.fullName} onChange={(e) => update('fullName', e.target.value)} required /></label>
        <label>Student / employee ID<input value={form.studentId} onChange={(e) => update('studentId', e.target.value)} required /></label>
        <label>Email<input type="email" value={form.email} onChange={(e) => update('email', e.target.value)} required /></label>
        <label>Password (8+ characters)<input type="password" minLength="8" value={form.password} onChange={(e) => update('password', e.target.value)} required /></label>
        <p className="privacy">Location is collected only when you mark attendance.</p>
        {error && <p className="alert error">{error}</p>}
        {message && <p className="alert success">{message}</p>}
        <button className="primary" type="submit">Sign up</button>
      </form>
      <p className="auth-links"><Link to="/login">Already have an account?</Link></p>
    </AuthCard>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    const redirectTo = `${window.location.origin}/reset-password`;
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
    if (resetError) setError(resetError.message);
    else setMessage('Password reset instructions have been sent.');
  }
  return (
    <AuthCard title="Reset password">
      <form onSubmit={submit} className="form-stack">
        <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        {error && <p className="alert error">{error}</p>}
        {message && <p className="alert success">{message}</p>}
        <button className="primary" type="submit">Send reset link</button>
      </form>
      <p className="auth-links"><Link to="/login">Back to login</Link></p>
    </AuthCard>
  );
}

export function ResetPassword() {
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  async function submit(event) {
    event.preventDefault();
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) setError(updateError.message);
    else setMessage('Password updated. You can now log in.');
  }
  return (
    <AuthCard title="Choose a new password">
      <form onSubmit={submit} className="form-stack">
        <label>New password<input type="password" minLength="8" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {error && <p className="alert error">{error}</p>}
        {message && <p className="alert success">{message}</p>}
        <button className="primary" type="submit">Update password</button>
      </form>
    </AuthCard>
  );
}
