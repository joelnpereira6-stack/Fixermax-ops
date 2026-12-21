import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { supabase } from '@/api/supabase';
import { getProfile, signOut as apiSignOut } from '@/api/auth';
import type { Profile } from '@/api/types';
import { useToast } from '@/ui/Toast';
import { handleAppError, shouldSignOut } from './handleError';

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

  // Re-check the signed-in account when the app comes back to the front and every 5 minutes,
  // so a login the admin disabled is signed out promptly (offline never signs anyone out).
  const uid = profile?.id;
  const checking = useRef(false);
  useEffect(() => {
    if (!uid) return;
    const recheck = async () => {
      if (checking.current) return;
      checking.current = true;
      try {
        const p = await getProfile(uid);
        if (!p.active) throw Object.assign(new Error('Your account is disabled'), { code: '42501' });
        setProfile(p);
      } catch (e) {
        if (shouldSignOut(e)) { await supabase.auth.signOut().catch(() => undefined); setProfile(null); toast('Your account is disabled. Contact the admin.', 'error'); }
      } finally {
        checking.current = false;
      }
    };
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') recheck(); });
    const timer = setInterval(recheck, 5 * 60 * 1000);
    return () => { sub.remove(); clearInterval(timer); };
  }, [uid, toast]);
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
