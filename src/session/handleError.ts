import { toAppError } from '@/api/errors';

export async function handleAppError(
  e: unknown,
  deps: { signOut: () => Promise<void>; toast: (msg: string, tone?: 'ok' | 'error' | 'info') => void },
): Promise<void> {
  const err = toAppError(e);
  if (err.code === 'inactive') await deps.signOut();
  deps.toast(err.message, 'error');
}
