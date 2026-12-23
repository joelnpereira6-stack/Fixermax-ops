import type { LeadOutcome } from '@/domain/leads';
import { supabase } from './supabase';
import { many, one, run } from './call';
import type { Job, Lead, LeadCall } from './types';

export function listLeads(f: { telecallerId?: string; statuses?: Lead['status'][] } = {}) {
  let q = supabase.from('leads').select('*').is('deleted_at', null).order('received_at', { ascending: false });
  if (f.telecallerId) q = q.eq('telecaller_id', f.telecallerId);
  if (f.statuses?.length) q = q.in('status', f.statuses);
  return many(q.returns<Lead[]>());
}
export const addLeads = (rows: { name: string; phone: string; area?: string | null; source?: string | null; notes?: string | null; telecaller_id: string | null }[]) =>
  many(supabase.from('leads').insert(rows).select('*').returns<Lead[]>());
export const assignLead = (id: string, telecallerId: string | null) =>
  one(supabase.from('leads').update({ telecaller_id: telecallerId }).eq('id', id).select('*').single<Lead>());
export const recordCall = (leadId: string, outcome: LeadOutcome, note: string | null, followUp: string | null, tags: string[] = []) =>
  one(supabase.rpc('record_call', { p_lead: leadId, p_outcome: outcome, p_note: note, p_follow_up: followUp, p_tags: tags }).single<Lead>());
/** Sets the real name on the lead and its customer. */
export const setLeadName = (leadId: string, name: string) =>
  one(supabase.rpc('set_lead_name', { p_lead: leadId, p_name: name }).single<Lead>());
export const leadCalls = (leadId: string) =>
  many(supabase.from('lead_calls').select('*').eq('lead_id', leadId).order('at', { ascending: false }).returns<LeadCall[]>());
export const convertLead = (leadId: string, technicianId: string | null, scheduledAt: string | null) =>
  one(supabase.rpc('convert_lead', { p_lead: leadId, p_technician: technicianId, p_scheduled: scheduledAt }).single<Job>());
export const getLead = (id: string) => one(supabase.from('leads').select('*').eq('id', id).single<Lead>());

/** Imports spreadsheet rows as leads; fills empty customer details. Returns how many were added. */
export const importLeads = (rows: object[], telecallerId: string | null, source: string | null) =>
  run(supabase.rpc('import_leads', { p_rows: rows, p_telecaller: telecallerId, p_source: source })) as Promise<number>;

/** Leads added in a date range (YYYY-MM-DD, India time), for reports. */
export const leadsBetween = (from: string, to: string) =>
  many(supabase.from('leads').select('*').is('deleted_at', null)
    .gte('created_at', `${from}T00:00:00+05:30`).lte('created_at', `${to}T23:59:59.999+05:30`).order('created_at').limit(10000).returns<Lead[]>());

export const markCalled = (leadId: string) => run(supabase.rpc('mark_called', { p_lead: leadId }));
/** Active technicians (id + name), for booking a job. Works for telecallers too. */
export const listTechnicians = () => run(supabase.rpc('list_technicians')) as Promise<{ id: string; full_name: string }[]>;
/** id → name of office staff and telecallers, to show who called a lead. */
export const staffNames = () => run(supabase.rpc('staff_names')) as Promise<{ id: string; full_name: string }[]>;
