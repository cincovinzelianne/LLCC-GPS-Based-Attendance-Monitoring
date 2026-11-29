import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import llccLogo from '../../assets/llcc.jpg';

function AuthCard({ title, subtitle, children }) {
  return (
    <main className="auth-layout">
      <section className="auth-card">
        <aside className="auth-brand">
          <div className="auth-logo-frame"><img src={llccLogo} alt="Lapu-Lapu City College seal" /></div>
          <p className="auth-brand-kicker">Lapu-Lapu City College</p>
          <h2>Attendance, made simple.</h2>
          <p className="auth-brand-copy">A secure campus attendance experience for the LLCC community.</p>
          <span className="auth-brand-rule" />
          <small>Learn. Lead. Serve.</small>
        </aside>
        <div className="auth-content">
          <header className="auth-heading">
            <p className="auth-eyebrow">LLCC · GPS Attendance</p>
            <h1>{title}</h1>
            {subtitle && <p>{subtitle}</p>}
          </header>
          {children}
        </div>
      </section>
    </main>
  );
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
    <AuthCard title="Welcome back" subtitle="Sign in with your official LLCC account to continue.">
      <form onSubmit={submit} className="form-stack auth-form">
        <label>Official LLCC email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@llcc.edu.ph" required /></label>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {error && <p className="alert error">{error}</p>}
        <button className="primary" type="submit">Log in</button>
      </form>
      <p className="auth-links"><Link to="/signup">Create account</Link><Link to="/forgot-password">Forgot password?</Link></p>
    </AuthCard>
  );
}

export function Signup() {
  const [form, setForm] = useState({
    lastName: '',
    firstName: '',
    middleName: '',
    studentId: '',
    year: '4th Year',
    collegeDepartment: '',
    section: '',
    email: '',
    password: '',
  });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const sectionsByDepartment = {
    'College of Technology': [
      'BSIT Comptech 4A',
      'BSIT Comptech 4B',
      'BSIT Comptech 4C',
      'BSIT Comptech 4D',
      'BSIT Electronics 4AE',
    ],
    'College of Education': [
      'BEED 4A',
      'BEED 4B',
      'BSED English 4A',
      'BSED English 4B',
      'BSED Filipino 4A',
      'BSED Mathematics 4A',
      'BSED SOCIAL STUDIES 4A',
    ],
    'College of Hospitality & Tourism Management': [
      'BSTM 4A',
      'BSTM 4B',
      'BSHM 4A',
      'BSHM 4B',
      'BSHM 4C',
    ],
  };
  async function submit(event) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!supabase) return setError('Supabase environment variables are not configured.');
    if (!/^[^@\s]+@llcc\.edu\.ph$/i.test(form.email)) {
      return setError('Use your official LLCC email address (@llcc.edu.ph).');
    }
    const { error: signUpError } = await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: {
        data: {
          full_name: `${form.firstName} ${form.middleName ? `${form.middleName} ` : ''}${form.lastName}`.trim(),
          last_name: form.lastName,
          first_name: form.firstName,
          middle_name: form.middleName,
          student_id: form.studentId,
          year: form.year,
          college_department: form.collegeDepartment,
          section: form.section,
        },
      },
    });
    if (signUpError) setError(signUpError.message);
    else setMessage('Account created. Check your email if confirmation is enabled, then log in.');
  }
  function update(field, value) { setForm((current) => ({ ...current, [field]: value })); }
  return (
    <AuthCard title="Create your account" subtitle="Enter your student details to get started.">
      <form onSubmit={submit} className="form-stack signup-form">
        <label className="signup-last-name">Last name<input autoComplete="family-name" value={form.lastName} onChange={(e) => update('lastName', e.target.value)} required /></label>
        <label className="signup-first-name">First name<input autoComplete="given-name" value={form.firstName} onChange={(e) => update('firstName', e.target.value)} required /></label>
        <label className="signup-middle-name">Middle name<input autoComplete="additional-name" value={form.middleName} onChange={(e) => update('middleName', e.target.value)} /></label>
        <label className="signup-student-id">Student ID<input value={form.studentId} onChange={(e) => update('studentId', e.target.value)} required /></label>
        <label className="signup-year">Year
          <select value={form.year} onChange={(e) => update('year', e.target.value)}>
            <option>1st Year</option>
            <option>2nd Year</option>
            <option>3rd Year</option>
            <option>4th Year</option>
          </select>
        </label>
        <label className="signup-department">College department
          <select
            value={form.collegeDepartment}
            onChange={(e) => setForm((current) => ({ ...current, collegeDepartment: e.target.value, section: '' }))}
            required
          >
            <option value="">Select department</option>
            <option>College of Technology</option>
            <option>College of Education</option>
            <option>College of Hospitality &amp; Tourism Management</option>
          </select>
        </label>
        {form.collegeDepartment && (
          <label className="signup-section">Section
            <select value={form.section} onChange={(e) => update('section', e.target.value)} required>
              <option value="">Select section</option>
              {sectionsByDepartment[form.collegeDepartment].map((section) => (
                <option key={section}>{section}</option>
              ))}
            </select>
          </label>
        )}
        <label className="signup-email">Official LLCC email<input autoComplete="email" type="email" value={form.email} onChange={(e) => update('email', e.target.value)} placeholder="name@llcc.edu.ph" required /></label>
        <label className="signup-password">Password<input autoComplete="new-password" type="password" minLength="8" value={form.password} onChange={(e) => update('password', e.target.value)} required /></label>
        <div className="signup-footer">
          <p className="privacy">Location is collected only when marking attendance.</p>
          {error && <p className="alert error">{error}</p>}
          {message && <p className="alert success">{message}</p>}
          <button className="primary" type="submit">Create account</button>
          <p className="auth-links"><Link to="/login">Already have an account? <strong>Sign in</strong></Link></p>
        </div>
      </form>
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
    <AuthCard title="Reset password" subtitle="We’ll send a secure reset link to your LLCC email.">
      <form onSubmit={submit} className="form-stack auth-form">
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
    <AuthCard title="Choose a new password" subtitle="Create a new password for your account.">
      <form onSubmit={submit} className="form-stack auth-form">
        <label>New password<input type="password" minLength="8" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {error && <p className="alert error">{error}</p>}
        {message && <p className="alert success">{message}</p>}
        <button className="primary" type="submit">Update password</button>
      </form>
    </AuthCard>
  );
}
