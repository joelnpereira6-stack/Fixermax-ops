import { supabase } from './supabase';
import { many, one, run } from './call';
import type { Expense, ExpenseCategory, PaymentMode } from './types';

export type ExpenseInput = {
  category: ExpenseCategory; amount_paise: number; paid_by: PaymentMode; vendor?: string | null; note?: string | null;
  job_id?: string | null; day?: string; client_key: string;
  /** The person who spent it; null for a company purchase (then company is true). */
  user_id: string | null; company: boolean;
};

/** Saves an expense. Saving the same one twice (double tap or retry) returns the first copy. */
export async function addExpense(input: ExpenseInput): Promise<Expense> {
  try {
    return await one(supabase.from('expenses').insert(input).select('*').single<Expense>());
  } catch (e) {
    const existing = await run(supabase.from('expenses').select('*').eq('client_key', input.client_key).maybeSingle<Expense>());
    if (existing) return existing;
    throw e;
  }
}

export function listExpenses(f: { from: string; to: string; userId?: string | null; company?: boolean }) {
  let q = supabase.from('expenses').select('*').is('deleted_at', null).gte('day', f.from).lte('day', f.to).order('day', { ascending: false }).order('created_at', { ascending: false });
  if (f.userId) q = q.eq('user_id', f.userId);
  if (f.company) q = q.eq('company', true);
  return many(q.returns<Expense[]>());
}

export const deleteExpense = (id: string) => run(supabase.from('expenses').delete().eq('id', id));
/** Office (Expenses section): correct an expense. Logged. */
export const updateExpense = (id: string, patch: Partial<Pick<Expense, 'category' | 'amount_paise' | 'paid_by' | 'vendor' | 'note'>>) =>
  run(supabase.from('expenses').update(patch).eq('id', id).select('id')).then((r) => {
    if (!(r as unknown[])?.length) throw new Error('You cannot change this expense');
  });
