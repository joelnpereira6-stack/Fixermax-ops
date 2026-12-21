export type AppErrorCode = 'offline' | 'forbidden' | 'inactive' | 'conflict' | 'rule' | 'unknown';

export class AppError extends Error {
  constructor(public code: AppErrorCode, message: string) {
    super(message);
    this.name = 'AppError';
  }
}

const OFFLINE = /network request failed|failed to fetch|fetch failed|load failed|networkerror/i;

export function toAppError(e: unknown): AppError {
  if (e instanceof AppError) return e;
  const err = e as { code?: string; message?: string } | null;
  const msg = err?.message ?? '';
  if (OFFLINE.test(msg)) return new AppError('offline', 'No internet. Your details are kept — tap Retry.');
  if (err?.code === '23505') return new AppError('conflict', 'This was already saved.');
  if (/account is disabled/i.test(msg)) return new AppError('inactive', 'Your account is disabled. Contact the admin.');
  if (err?.code === '42501' || /permission denied|row-level security|not allowed/i.test(msg)) {
    return new AppError('forbidden', 'You do not have access to do this.');
  }
  if (err?.code === 'P0001' && msg) return new AppError('rule', msg);
  return new AppError('unknown', 'Something went wrong. Please try again.');
}
