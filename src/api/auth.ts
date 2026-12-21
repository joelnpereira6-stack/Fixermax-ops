import { usernameToEmail } from '@/domain/username';
import { supabase } from './supabase';
import { many, one, run } from './call';
import { AppError, toAppError } from './errors';
import type { Profile } from './types';

export async function signIn(username: string, password: string): Promise<Profile> {
  const { data, error } = await supabase.auth.signInWithPassword({ email: usernameToEmail(username), password });
  if (error) {
    if (/invalid|credentials/i.test(error.message)) throw new AppError('rule', 'Wrong username or password');
    if (/banned/i.test(error.message)) throw new AppError('inactive', 'Your account is disabled. Contact the admin.');
    throw toAppError(error);
  }
  const profile = await getProfile(data.user.id);
  if (!profile.active) {
    await supabase.auth.signOut();
    throw new AppError('inactive', 'Your account is disabled. Contact the admin.');
  }
  await supabase.rpc('log_event', { p_action: 'sign_in' });
  return profile;
}

export async function signOut(): Promise<void> {
  await supabase.rpc('log_event', { p_action: 'sign_out' }).then(undefined, () => undefined);
  await supabase.auth.signOut();
}

export async function getProfile(id: string): Promise<Profile> {
  return one(supabase.from('profiles').select('*').eq('id', id).single<Profile>());
}

export async function changePassword(newPassword: string): Promise<void> {
  if (newPassword.length < 8) throw new AppError('rule', 'Use at least 8 characters');
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw toAppError(error);
  await run(supabase.rpc('password_changed'));
}
