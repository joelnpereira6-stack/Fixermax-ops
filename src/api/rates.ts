import { supabase } from './supabase';
import { many, one, run } from './call';
import type { RateItem } from './types';

export const listRates = (includeInactive = false) => {
  let q = supabase.from('rate_items').select('*').order('sort');
  if (!includeInactive) q = q.eq('active', true);
  return many(q.returns<RateItem[]>());
};
export const saveRate = (r: Partial<RateItem> & { name: string; unit: string; rate_paise: number }) =>
  r.id
    ? one(supabase.from('rate_items').update(r).eq('id', r.id).select('*').single<RateItem>())
    : one(supabase.from('rate_items').insert(r).select('*').single<RateItem>());
