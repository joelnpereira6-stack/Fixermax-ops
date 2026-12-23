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
/** Main admin only. Old bills keep their lines; the item just leaves the list. */
export const deleteRate = (id: string) => run(supabase.from('rate_items').delete().eq('id', id).select('id')).then((r) => {
  if (!(r as unknown[])?.length) throw new Error('Only the main admin can delete a rate');
});
/** Swap the order of two items. */
export const swapRates = async (a: RateItem, b: RateItem) => {
  await run(supabase.from('rate_items').update({ sort: b.sort === a.sort ? b.sort + 1 : b.sort }).eq('id', a.id));
  await run(supabase.from('rate_items').update({ sort: a.sort }).eq('id', b.id));
};
/** Main admin: update the whole price list from pasted lines, matched by item name. */
export const importRates = (rows: { name: string; unit: string; rate_paise: number }[], hideMissing: boolean) =>
  run(supabase.rpc('import_rates', { p_rows: rows, p_hide_missing: hideMissing })) as Promise<{ added: number; updated: number; hidden: number }>;
