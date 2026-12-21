import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/api/supabase';
import { getProfile, signOut as apiSignOut } from '@/api/auth';
import type { Profile } from '@/api/types';
import { useToast } from '@/ui/Toast';
import { handleAppError } from './handleError';

type Session = {
  profile: Profile | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setProfile: (p: Profile | null) => void;
  signOut: () => Promise<void>;
  onError: (e: unknown) => Promise<void>;
};
const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  const load = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const uid = data.session?.user.id;
    if (!uid) { setProfile(null); return; }
    try {
      const p = await getProfile(uid);
      if (!p.active) { await supabase.auth.signOut(); setProfile(null); toast('Your account is disabled. Contact the admin.', 'error'); return; }
      setProfile(p);
    } catch {
      setProfile(null); // keep it simple: a failed profile load (e.g. offline at launch) falls back to sign-in
    }
  }, [toast]);

  useEffect(() => {
    load().finally(() => setLoading(false));
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') setProfile(null);
    });
    return () => data.subscription.unsubscribe();
  }, [load]);

  const signOut = useCallback(async () => { await apiSignOut(); setProfile(null); }, []);
  const onError = useCallback((e: unknown) => handleAppError(e, { signOut, toast }), [signOut, toast]);

  const value = useMemo(() => ({ profile, loading, refresh: load, setProfile, signOut, onError }), [profile, loading, load, signOut, onError]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSession must be inside SessionProvider');
  return s;
}

/** For screens that require a signed-in user. */
export function useMe(): Profile {
  const { profile } = useSession();
  if (!profile) throw new Error('Not signed in');
  return profile;
}
