import { toAppError } from '@/api/errors';

export async function handleAppError(
  e: unknown,
  deps: { signOut: () => Promise<void>; toast: (msg: string, tone?: 'ok' | 'error' | 'info') => void },
): Promise<void> {
  const err = toAppError(e);
  if (err.code === 'inactive') await deps.signOut();
  deps.toast(err.message, 'error');
}

/** After a background re-check of the user's own profile: sign out only if it's gone (hidden by RLS = disabled) or disabled. */
export function shouldSignOut(e: unknown): boolean {
  const err = toAppError(e);
  return err.code === 'inactive' || (err.code === 'rule' && /^Not found/.test(err.message));
}
