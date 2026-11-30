import { createContext, useContext, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });
    return () => subscription.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase || !session?.user) {
      setProfile(null);
      setProfileError('');
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    supabase
      .from('profiles')
      .select('id,full_name,student_id,role')
      .eq('id', session.user.id)
      .single()
      .then(({ data, error }) => {
        if (active) {
          setProfile(data);
          setProfileError(error?.message || '');
        }
      })
      .catch((error) => {
        if (active) {
          setProfile(null);
          setProfileError(error.message || 'Unable to load your profile.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [session]);

  const syncProfile = (updates) => setProfile((current) => current ? { ...current, ...updates } : current);
  const value = { session, profile, profileError, user: session?.user || null, loading, syncProfile };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
