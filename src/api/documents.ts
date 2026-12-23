import type { DocKind, Line } from '@/domain/billing';
import { supabase } from './supabase';
import { many, one, run } from './call';
import { AppError } from './errors';
import type { Doc, PaymentMode, PaymentStatus } from './types';

export type DocInput = {
  kind: DocKind; job_id?: string | null; customer_name: string; customer_phone?: string | null; customer_address?: string | null;
  valid_until?: string | null; lines: Line[]; discount_paise: number; gst_percent: number | null; notes?: string | null;
  payment_status?: PaymentStatus; payment_mode?: PaymentMode | null; paid_paise?: number; client_key: string;
  /** Who did the work (office can choose; a technician's own bill is always theirs). */
  technician_id?: string | null;
};

/** Saves once per client_key: a second tap returns the bill already saved instead of a duplicate. */
export async function saveDocument(input: DocInput): Promise<Doc> {
  if (!input.customer_name.trim()) throw new AppError('rule', 'Add the customer name');
  if (!input.lines.length) throw new AppError('rule', 'Add at least one item');
  try {
    return await one(supabase.from('documents').insert({ ...input, total_paise: 0 }).select('*').single<Doc>());
  } catch (e) {
    if (e instanceof AppError && e.code === 'conflict') {
      return one(supabase.from('documents').select('*').eq('client_key', input.client_key).single<Doc>());
    }
    throw e;
  }
}
export function listDocuments(f: { kind?: DocKind; createdBy?: string; jobId?: string; search?: string } = {}) {
  let q = supabase.from('documents').select('*').is('deleted_at', null).order('created_at', { ascending: false }).limit(200);
  if (f.kind) q = q.eq('kind', f.kind);
  if (f.createdBy) q = q.eq('created_by', f.createdBy);
  if (f.jobId) q = q.eq('job_id', f.jobId);
  const term = f.search?.replace(/[%,()*\\"]/g, ' ').trim();
  if (term) q = q.or(`customer_name.ilike.%${term}%,number.ilike.%${term}%`);
  return many(q.returns<Doc[]>());
}
export const getDocument = (id: string) => one(supabase.from('documents').select('*').eq('id', id).single<Doc>());
export const updatePayment = (id: string, p: { payment_status: PaymentStatus; payment_mode: PaymentMode | null; paid_paise: number }) =>
  one(supabase.from('documents').update(p).eq('id', id).select('*').single<Doc>());

/** Invoices or quotations dated in a range, for reports. */
export const documentsBetween = (kind: DocKind, from: string, to: string) =>
  many(supabase.from('documents').select('*').eq('kind', kind).is('deleted_at', null).gte('doc_date', from).lte('doc_date', to).order('doc_date').limit(10000).returns<Doc[]>());

/** Office edits a saved bill. Totals and the number are recalculated/kept by the server. */
export const updateDocument = (id: string, patch: Partial<Omit<DocInput, 'kind' | 'client_key'>>) =>
  one(supabase.from('documents').update(patch).eq('id', id).select('*').single<Doc>());

/** Main admin only: moves the record to deleted (kept in the activity log). */
export const removeRecord = (table: 'jobs' | 'documents' | 'leads' | 'expenses' | 'customers', id: string) =>
  run(supabase.rpc('remove_record', { p_table: table, p_id: id }));
