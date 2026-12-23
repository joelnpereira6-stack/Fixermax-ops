import type { Role, Section } from '@/domain/roles';
import { supabase } from './supabase';
import { many, one, run } from './call';
import { AppError, toAppError } from './errors';
import type { Profile } from './types';

export const listUsers = () => many(supabase.from('profiles').select('*').is('deleted_at', null).order('role').order('full_name').returns<Profile[]>());
export const listStaff = (role: Role) => many(supabase.from('profiles').select('*').eq('role', role).eq('active', true).order('full_name').returns<Profile[]>());

type Req =
  | { op: 'create'; username: string; password: string; full_name: string; phone?: string | null; role: Role; sections: Section[] }
  | { op: 'reset_password'; user_id: string; password: string }
  | { op: 'set_active'; user_id: string; active: boolean }
  | { op: 'update'; user_id: string; full_name?: string; phone?: string | null; role?: Role; sections?: Section[] };

export async function adminUsers(req: Req): Promise<{ user_id?: string }> {
  const { data, error } = await supabase.functions.invoke('admin-users', { body: req });
  if (error) {
    // The function replies with {ok:false,error:"..."}; surface that message.
    const ctx = (error as { context?: Response }).context;
    if (ctx && typeof ctx.json === 'function') {
      const b = await ctx.json().catch(() => null);
      if (b?.error) throw new AppError('rule', b.error);
    }
    throw toAppError(error);
  }
  if (!data?.ok) throw new AppError('rule', data?.error ?? 'Could not complete');
  return data;
}

/** Temporary password shown once to the admin: 10 chars, no look-alike letters. */
export function tempPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 10; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

/** Main admin: remove a login for good. Their past work stays in reports and the activity log. */
export const removeUser = (id: string) => run(supabase.rpc('remove_user', { p_user: id }));

/** Links this phone to the signed-in person so they get notifications (e.g. new leads). */
export const registerPushToken = (token: string, platform: string) =>
  run(supabase.rpc('register_push_token', { p_token: token, p_platform: platform }));
