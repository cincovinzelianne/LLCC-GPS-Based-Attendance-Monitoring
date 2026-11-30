import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { useAuth } from '../../app/AuthContext';
import { supabase } from '../../lib/supabase';
import { STUDENT_DEPARTMENTS, STUDENT_SECTIONS_BY_DEPARTMENT, STUDENT_YEARS } from '../auth/studentOptions';

const EMPTY_DETAILS = {
  first_name: '',
  middle_name: '',
  last_name: '',
  student_id: '',
  year: '',
  college_department: '',
  section: '',
};

export default function ProfilePage() {
  const { user, profile, syncProfile } = useAuth();
  const queryClient = useQueryClient();
  const [details, setDetails] = useState(EMPTY_DETAILS);
  const [adminDisplayName, setAdminDisplayName] = useState('');
  const [detailsMessage, setDetailsMessage] = useState('');
  const [detailsError, setDetailsError] = useState('');
  const [savingDetails, setSavingDetails] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailMessage, setEmailMessage] = useState('');
  const [emailError, setEmailError] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const profileQuery = useQuery({
    queryKey: ['account-profile', user?.id],
    enabled: Boolean(supabase && user?.id),
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles')
        .select('id,full_name,first_name,middle_name,last_name,student_id,year,college_department,section,role')
        .eq('id', user.id)
        .single();
      if (error) throw error;
      return data;
    },
  });
  const accountProfile = profileQuery.data;
  const isAdmin = accountProfile?.role === 'admin';
  const isStudent = accountProfile?.role === 'user';

  useEffect(() => {
    if (!accountProfile) return;
    setAdminDisplayName(accountProfile.full_name || user?.user_metadata?.full_name || '');
    setDetails({
      first_name: accountProfile.first_name || '',
      middle_name: accountProfile.middle_name || '',
      last_name: accountProfile.last_name || '',
      student_id: accountProfile.student_id || '',
      year: accountProfile.year || '',
      college_department: accountProfile.college_department || '',
      section: accountProfile.section || '',
    });
  }, [accountProfile, user?.user_metadata?.full_name]);

  const years = [...new Set([...STUDENT_YEARS, details.year].filter(Boolean))];
  const departments = [...new Set([...STUDENT_DEPARTMENTS, details.college_department].filter(Boolean))];
  const sections = [...new Set([
    ...(STUDENT_SECTIONS_BY_DEPARTMENT[details.college_department] || []),
    details.section,
  ].filter(Boolean))];

  async function saveDetails(event) {
    event.preventDefault();
    setDetailsError('');
    setDetailsMessage('');
    if (!supabase || !user?.id) {
      setDetailsError('Your account session is unavailable. Sign in again and retry.');
      return;
    }

    const firstName = details.first_name.trim();
    const middleName = details.middle_name.trim();
    const lastName = details.last_name.trim();
    const studentId = details.student_id.trim();
    const fullName = isAdmin
      ? adminDisplayName.trim()
      : [firstName, middleName, lastName].filter(Boolean).join(' ');
    if (!fullName || (!isAdmin && (!firstName || !lastName || (isStudent && (!studentId || !details.year || !details.college_department || !details.section))))) {
      setDetailsError(isAdmin ? 'Enter your administrator display name.' : 'Complete the required name and student information fields.');
      return;
    }

    const profileUpdates = isAdmin ? { full_name: fullName } : {
      full_name: fullName,
      first_name: firstName,
      middle_name: middleName || null,
      last_name: lastName,
      student_id: studentId || null,
      year: details.year || null,
      college_department: details.college_department || null,
      section: details.section || null,
    };
    setSavingDetails(true);
    try {
      const { data, error } = await supabase.from('profiles').update(profileUpdates).eq('id', user.id)
        .select('id,full_name,first_name,middle_name,last_name,student_id,year,college_department,section,role')
        .single();
      if (error) throw error;
      if (!isAdmin) setDetails(data);
      setAdminDisplayName(data.full_name || '');
      setDetailsMessage('Profile details saved.');
      syncProfile({ full_name: data.full_name, student_id: data.student_id });
      queryClient.setQueryData(['account-profile', user.id], data);
      queryClient.invalidateQueries({ queryKey: ['admin-students'] });
      queryClient.invalidateQueries({ queryKey: ['admin-attendance-report'] });
    } catch (saveError) {
      setDetailsError(saveError.message || 'Could not save your profile details.');
    } finally {
      setSavingDetails(false);
    }
  }

  async function saveEmail(event) {
    event.preventDefault();
    setEmailError('');
    setEmailMessage('');
    const email = newEmail.trim();
    if (!/^[^@\s]+@llcc\.edu\.ph$/i.test(email)) {
      setEmailError('Use an official LLCC email address ending in @llcc.edu.ph.');
      return;
    }
    if (email.toLowerCase() === user?.email?.toLowerCase()) {
      setEmailError('Enter an email address different from your current one.');
      return;
    }
    setSavingEmail(true);
    try {
      const { error } = await supabase.auth.updateUser({ email });
      if (error) throw error;
      setNewEmail('');
      setEmailMessage(`A confirmation link was sent to ${email}. Your sign-in email changes after verification.`);
    } catch (saveError) {
      setEmailError(saveError.message || 'Could not request an email change.');
    } finally {
      setSavingEmail(false);
    }
  }

  async function savePassword(event) {
    event.preventDefault();
    setPasswordError('');
    setPasswordMessage('');
    if (password.length < 8) {
      setPasswordError('Your new password must be at least 8 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setPasswordError('The passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setPassword('');
      setConfirmPassword('');
      setPasswordMessage('Password updated successfully.');
    } catch (saveError) {
      setPasswordError(saveError.message || 'Could not update your password.');
    } finally {
      setSavingPassword(false);
    }
  }

  if (profileQuery.isLoading) return <div className="page-status">Loading profile...</div>;
  if (!accountProfile) {
    return (
      <div className="page profile-page">
        <p className="alert error">{profileQuery.error?.message || 'Your profile could not be loaded.'}</p>
      </div>
    );
  }

  return (
    <div className="page profile-page">
      <header className="student-page-heading profile-page-heading">
        <div>
          <p className="eyebrow">Account settings</p>
          <h1>{isAdmin ? 'Administrator profile' : 'Profile management'}</h1>
          <p>{isAdmin ? 'Manage your administrator display name, sign-in email, and password.' : 'Update your student details, LLCC sign-in email, and password.'}</p>
        </div>
        <Link className="student-outline-link" to={profile?.role === 'admin' ? '/admin' : '/'}>
          Back to {profile?.role === 'admin' ? 'admin console' : 'dashboard'}
        </Link>
      </header>

      <div className="profile-card-grid">
        <form className="panel form-stack profile-card profile-details-card" onSubmit={saveDetails}>
          <div className="profile-card-heading">
            <p className="eyebrow">{isAdmin ? 'Administrator account' : 'Personal information'}</p>
            <h2>{isAdmin ? 'Edit administrator profile' : 'Edit student profile'}</h2>
            <p>{isAdmin ? 'Update the display name for your admin account.' : 'These details are used in your attendance records and reports.'}</p>
          </div>
          {isAdmin
            ? <div className="profile-fields"><label className="profile-field-wide">Administrator display name<input value={adminDisplayName} onChange={(event) => setAdminDisplayName(event.target.value)} autoComplete="name" required /></label></div>
            : <div className="profile-fields">
                <label>First name<input value={details.first_name} onChange={(event) => setDetails({ ...details, first_name: event.target.value })} autoComplete="given-name" required /></label>
                <label>Middle name<input value={details.middle_name} onChange={(event) => setDetails({ ...details, middle_name: event.target.value })} autoComplete="additional-name" /></label>
                <label>Last name<input value={details.last_name} onChange={(event) => setDetails({ ...details, last_name: event.target.value })} autoComplete="family-name" required /></label>
                <label>Student ID<input value={details.student_id} onChange={(event) => setDetails({ ...details, student_id: event.target.value })} required={isStudent} /></label>
                <label>Year<select value={details.year} onChange={(event) => setDetails({ ...details, year: event.target.value })} required={isStudent}>
                  <option value="">Select year</option>{years.map((year) => <option key={year}>{year}</option>)}
                </select></label>
                <label>Department<select value={details.college_department} onChange={(event) => setDetails({ ...details, college_department: event.target.value, section: '' })} required={isStudent}>
                  <option value="">Select department</option>{departments.map((department) => <option key={department}>{department}</option>)}
                </select></label>
                <label className="profile-field-wide">Section<select value={details.section} onChange={(event) => setDetails({ ...details, section: event.target.value })} disabled={!details.college_department} required={isStudent}>
                  <option value="">Select section</option>{sections.map((section) => <option key={section}>{section}</option>)}
                </select></label>
              </div>}
          {detailsError && <p className="alert error">{detailsError}</p>}
          {detailsMessage && <p className="alert success">{detailsMessage}</p>}
          <button className="primary" type="submit" disabled={savingDetails}>{savingDetails ? 'Saving...' : isAdmin ? 'Save admin profile' : 'Save profile details'}</button>
        </form>

        <form className="panel form-stack profile-card" onSubmit={saveEmail}>
          <div className="profile-card-heading">
            <p className="eyebrow">Sign-in email</p>
            <h2>Change email address</h2>
            <p>A confirmation link is required before the new address becomes active.</p>
          </div>
          <label>Current email<input type="email" value={user?.email || ''} readOnly /></label>
          <label>New LLCC email<input type="email" value={newEmail} onChange={(event) => setNewEmail(event.target.value)} placeholder="name@llcc.edu.ph" autoComplete="email" required /></label>
          {emailError && <p className="alert error">{emailError}</p>}
          {emailMessage && <p className="alert success">{emailMessage}</p>}
          <button className="secondary" type="submit" disabled={savingEmail}>{savingEmail ? 'Sending confirmation...' : 'Send email confirmation'}</button>
        </form>

        <form className="panel form-stack profile-card" onSubmit={savePassword}>
          <div className="profile-card-heading">
            <p className="eyebrow">Account security</p>
            <h2>Change password</h2>
            <p>Choose a password with at least 8 characters.</p>
          </div>
          <label>New password<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength="8" autoComplete="new-password" required /></label>
          <label>Confirm new password<input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength="8" autoComplete="new-password" required /></label>
          {passwordError && <p className="alert error">{passwordError}</p>}
          {passwordMessage && <p className="alert success">{passwordMessage}</p>}
          <button className="secondary" type="submit" disabled={savingPassword}>{savingPassword ? 'Updating...' : 'Update password'}</button>
        </form>
      </div>
    </div>
  );
}
