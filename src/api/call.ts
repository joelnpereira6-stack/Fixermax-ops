import { toAppError } from './errors';

/** Unwraps a Supabase result, turning every failure into an AppError with a friendly message. */
export async function run<T>(p: PromiseLike<{ data: T; error: unknown }>): Promise<T> {
  let res: { data: T; error: unknown };
  try {
    res = await p;
  } catch (e) {
    throw toAppError(e);
  }
  if (res.error) throw toAppError(res.error);
  return res.data;
}

/** For queries that must return exactly one row. */
export async function one<T>(p: PromiseLike<{ data: T | null; error: unknown }>): Promise<T> {
  const data = await run(p);
  if (data === null || data === undefined) throw toAppError({ code: 'P0001', message: 'Not found. It may have been removed.' });
  return data;
}

/** For list queries: always an array. */
export async function many<T>(p: PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  return (await run(p)) ?? [];
}
