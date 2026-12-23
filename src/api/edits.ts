import { supabase } from './supabase';
import { one, run } from './call';
import type { Attendance, Customer, Job, Lead } from './types';

// ---- jobs
export type JobPatch = Partial<Pick<Job, 'customer_name' | 'customer_phone' | 'address' | 'map_url' | 'notes' | 'job_type' | 'scheduled_at' | 'technician_id'>>;
/** Office: any open job. Telecallers: jobs booked from a lead until the technician starts. */
export const updateJobDetails = (id: string, patch: JobPatch) => one(supabase.rpc('update_job', { p_job: id, p_fields: patch }).single<Job>());
export const jobStepBack = (id: string) => one(supabase.rpc('job_step_back', { p_job: id }).single<Job>());
export const restoreJob = (id: string) => one(supabase.rpc('restore_job', { p_job: id }).single<Job>());

// ---- leads
export const addLead = (f: { name: string; phone: string; area: string; notes: string }) =>
  run(supabase.rpc('add_lead', { p_name: f.name, p_phone: f.phone, p_area: f.area, p_notes: f.notes })) as Promise<{ id: string; existing: boolean }>;
export type LeadPatch = Partial<Pick<Lead, 'name' | 'phone' | 'area' | 'notes' | 'follow_up_on' | 'telecaller_id'>>;
export const updateLead = (id: string, patch: LeadPatch) => one(supabase.rpc('update_lead', { p_lead: id, p_fields: patch }).single<Lead>());
export const reopenLead = (id: string, followUp: string | null) => one(supabase.rpc('reopen_lead', { p_lead: id, p_follow_up: followUp }).single<Lead>());

// ---- customers
export const changeCustomerPhone = (id: string, phone: string) => one(supabase.rpc('change_customer_phone', { p_customer: id, p_phone: phone }).single<Customer>());
export type Contact = { kind: 'lead' | 'customer'; id: string; customer_id: string | null; name: string; phone: string; address: string | null; map_url: string | null; status: string | null; at: string | null };
export const findContacts = (q: string) => run(supabase.rpc('find_contacts', { p_q: q })) as Promise<Contact[]>;

// ---- attendance and alerts
export const officeCheckIn = (userId: string, day: string, atIso: string) =>
  one(supabase.rpc('office_check_in', { p_user: userId, p_day: day, p_at: atIso }).single<Attendance>());
export const officeCheckOut = (attendanceId: string, atIso: string, cashPaise: number | null) =>
  one(supabase.rpc('office_check_out', { p_attendance: attendanceId, p_at: atIso, p_cash: cashPaise }).single<Attendance>());
export const sendAlert = (userIds: string[], title: string, body: string) =>
  run(supabase.rpc('send_alert', { p_users: userIds, p_title: title, p_body: body })) as Promise<number>;
export type Notice = { id: string; user_id: string; title: string; body: string; kind: string; created_at: string; seen_at: string | null };
export const unseenNotices = (userId: string) =>
  run(supabase.from('user_notices').select('*').eq('user_id', userId).is('seen_at', null).order('created_at', { ascending: true }).limit(20)) as Promise<Notice[]>;
export const markNoticeSeen = (id: string) => run(supabase.rpc('mark_notice_seen', { p_notice: id }));

// ---- reports
export type SalesReport = {
  from: string; to: string;
  totals: { bills: number; billed: number; collected: number; pending: number; avg: number; customers: number; paid_bills: number; unpaid_bills: number };
  previous: { billed: number; bills: number };
  quotations: { count: number; amount: number };
  by_day: { d: string; billed: number; collected: number; bills: number }[] | null;
  by_month: { m: string; billed: number; collected: number; bills: number }[];
  by_tech: { name: string; billed: number; collected: number; bills: number }[];
  by_item: { item: string; qty: number; amount: number }[];
  by_mode: { mode: string; amount: number; bills: number }[];
  by_source: { source: string; billed: number; bills: number }[];
};
export const salesReport = (from: string, to: string) => run(supabase.rpc('sales_report', { p_from: from, p_to: to })) as Promise<SalesReport>;
export type BilledCustomer = {
  name: string; phone: string; alt_phone: string | null; email: string | null; area: string | null; address: string | null; map_url: string | null;
  ac_units: string | null; source: string | null; bills: number; billed: number; paid: number; first_bill: string; last_bill: string; services: string | null;
};
export const billedCustomers = (from: string, to: string) => run(supabase.rpc('billed_customers', { p_from: from, p_to: to })) as Promise<BilledCustomer[]>;
export type Booking = { id: string; job_no: number; status: string; scheduled_at: string | null; technician_id: string | null; technician_name: string | null; address: string | null; notes: string | null; current: boolean };
export const leadBookings = (leadId: string) => run(supabase.rpc('lead_bookings', { p_lead: leadId })) as Promise<Booking[]>;
