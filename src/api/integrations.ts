import { supabase } from './supabase';
import { AppError } from './errors';

export type IntegrationStatus = {
  meta: { app_id: string; page_id: string; has_secret: boolean; has_token: boolean; last_ok: string | null; last_error: string | null };
  firebase: { has_key: boolean; project: string | null };
  webhook_url: string; verify_token: string | null;
};

/** Main admin settings for Meta lead ads and phone notifications (stored only on the server). */
export async function integrations<T = unknown>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('meta-leads', { body });
  if (error) {
    let msg = error.message;
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error; } catch { /* keep message */ }
    throw new AppError('rule', msg);
  }
  if (data?.error) throw new AppError('rule', data.error);
  return data as T;
}
