import type { Role, Section } from '@/domain/roles';
import type { JobStatus } from '@/domain/jobs';
import type { DocKind, Line } from '@/domain/billing';
import type { LeadOutcome } from '@/domain/leads';

export type Profile = {
  id: string; username: string; full_name: string; phone: string | null; role: Role; sections: Section[];
  active: boolean; must_change_password: boolean; created_at: string;
};
export type Attendance = {
  id: string; user_id: string; day: string; check_in_at: string; check_in_lat: number | null; check_in_lng: number | null;
  check_out_at: string | null; check_out_lat: number | null; check_out_lng: number | null; cash_in_hand_paise: number | null; checked_in_by?: string | null; checked_out_by?: string | null;
};
export type Job = {
  id: string; job_no: number; customer_name: string; customer_phone: string; address: string | null; map_url: string | null;
  ac_brand: string | null; ac_type: string | null; ac_tonnage: string | null; job_type: string; scheduled_at: string | null;
  notes: string | null; technician_id: string | null; status: JobStatus; photos_required_reached: boolean;
  photos_required_complete: boolean; work_done: string[]; work_notes: string | null; parts_used: string | null;
  lead_id: string | null; created_at: string; updated_at: string; customer_id?: string | null; closed_at?: string | null;
  /** Technician view only: true once the customer's contact is hidden (24 hours after the job closed). */
  contact_hidden?: boolean;
};
export type JobEvent = { id: string; job_id: string; status: JobStatus; by_user: string | null; at: string; lat: number | null; lng: number | null; note: string | null };
export type Photo = { id: string; owner_table: string; owner_id: string; step: string | null; path: string; taken_by: string; at: string };
export type RateItem = { id: string; name: string; unit: string; rate_paise: number; active: boolean; sort: number };
export type PaymentStatus = 'unpaid' | 'partly_paid' | 'paid';
export type PaymentMode = 'cash' | 'upi' | 'card' | 'bank';
export type Doc = {
  id: string; kind: DocKind; number: string; job_id: string | null; customer_name: string; customer_phone: string | null;
  customer_address: string | null; doc_date: string; valid_until: string | null; lines: Line[]; discount_paise: number;
  gst_percent: number | null; subtotal_paise: number; gst_paise: number; total_paise: number; payment_status: PaymentStatus;
  payment_mode: PaymentMode | null; paid_paise: number; notes: string | null; created_by: string; created_at: string;
  technician_id?: string | null; technician_name?: string | null; billed_by_name?: string | null; billed_by_role?: string | null; deleted_at?: string | null;
};
export type Lead = {
  id: string; name: string; phone: string; area: string | null; source: string | null; notes: string | null;
  telecaller_id: string | null; status: 'new' | 'follow_up' | 'converted' | 'closed'; follow_up_on: string | null;
  last_called_at: string | null; converted_job_id: string | null; created_at: string; customer_id: string | null;
  received_at: string; meta_lead_id: string | null; meta_form: string | null; meta_ad: string | null; meta_campaign: string | null;
  last_called_by: string | null; last_outcome: LeadOutcome | null; last_tags: string[];
  /** Asked not to get offers. */
  no_marketing?: boolean; last_offer_at?: string | null; last_offer_title?: string | null;
};
export type LeadCall = { id: string; lead_id: string; by_user: string; at: string; outcome: LeadOutcome; note: string | null; follow_up_on: string | null; tags?: string[] };
export type ActivityRow = {
  id: number; at: string; actor_id: string | null; action: string; table_name: string | null; row_id: string | null;
  before: Record<string, unknown> | null; after: Record<string, unknown> | null;
};
export type ExpenseCategory = 'petrol' | 'purchase' | 'other';
export type Expense = {
  id: string; user_id: string | null; day: string; category: ExpenseCategory; amount_paise: number; paid_by: PaymentMode;
  vendor: string | null; note: string | null; job_id: string | null; company: boolean; created_by: string; created_at: string;
};
export type LocationPoint = { id: number; user_id: string; at: string; lat: number; lng: number; accuracy: number | null; source: string };
export type Customer = {
  id: string; name: string; phone: string | null; alt_phone: string | null; email: string | null; address: string | null;
  area: string | null; map_url: string | null; ac_units: string | null; first_service_on: string | null;
  first_service_amount_paise: number | null; source: string | null; notes: string | null; created_at: string; updated_at: string;
};
export type CustomerReport = {
  customer: Customer;
  jobs: {
    id: string; job_no: number; status: JobStatus; job_type: string; scheduled_at: string | null; created_at: string;
    address: string | null; map_url: string | null; ac_brand: string | null; ac_type: string | null; ac_tonnage: string | null;
    work_done: string[]; work_notes: string | null; parts_used: string | null; technician: string | null;
    reached: { at: string; lat: number | null; lng: number | null } | null; completed_at: string | null;
    photos: { path: string; step: string | null; at: string }[];
  }[];
  bills: { id: string; number: string; doc_date: string; total_paise: number; payment_status: PaymentStatus }[];
  quotes: { id: string; number: string; doc_date: string; total_paise: number }[];
  total_billed_paise: number;
  calls: { at: string; outcome: LeadOutcome; note: string | null; follow_up_on: string | null; by: string | null }[];
  leads: { id: string; status: Lead['status']; follow_up_on: string | null; source: string | null; telecaller: string | null }[];
};
export type AppVersion = { version_code: number; version_name: string; apk_url: string; size_bytes: number | null; notes: string | null; created_at: string };
export type Offer = { id: string; title: string; message: string; poster_path: string | null; created_by: string | null; created_at: string; updated_at: string };
export type OfferSend = { offer_id: string; title: string; at: string; by_user: string | null };
