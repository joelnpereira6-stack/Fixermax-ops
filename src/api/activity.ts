import { supabase } from './supabase';
import { many, one, run } from './call';
import type { ActivityRow } from './types';

export function listActivity(f: { actorId?: string; since?: string; until?: string; action?: string; before?: number } = {}) {
  let q = supabase.from('activity_log').select('*').order('id', { ascending: false }).limit(100);
  if (f.actorId) q = q.eq('actor_id', f.actorId);
  if (f.since) q = q.gte('at', f.since);
  if (f.until) q = q.lt('at', f.until);
  if (f.action) q = q.eq('action', f.action);
  if (f.before) q = q.lt('id', f.before);
  return many(q.returns<ActivityRow[]>());
}
