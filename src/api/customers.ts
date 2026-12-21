import { supabase } from './supabase';
import { many, one, run } from './call';
import type { Customer, CustomerReport } from './types';

export type CustomerFields = Partial<Pick<Customer, 'name' | 'alt_phone' | 'email' | 'address' | 'area' | 'map_url' | 'ac_units' |
  'first_service_on' | 'first_service_amount_paise' | 'source' | 'notes'>>;

export const updateCustomer = (id: string, fields: CustomerFields) =>
  one(supabase.rpc('update_customer', { p_customer: id, p_fields: fields }).single<Customer>());

export const customerReport = (id: string) => run(supabase.rpc('customer_report', { p_customer: id })) as Promise<CustomerReport>;

/** Search by name, phone, area or address. */
export function searchCustomers(term: string) {
  let q = supabase.from('customers').select('*').is('deleted_at', null).order('updated_at', { ascending: false }).limit(100);
  const t = term.trim().replace(/[%,()]/g, ' ').trim();
  if (t) {
    const digits = t.replace(/\D/g, '');
    q = digits.length >= 4
      ? q.ilike('phone', `%${digits}%`)
      : q.or(`name.ilike.%${t}%,area.ilike.%${t}%,address.ilike.%${t}%`);
  }
  return many(q.returns<Customer[]>());
}

export const getCustomer = (id: string) => one(supabase.from('customers').select('*').eq('id', id).single<Customer>());
