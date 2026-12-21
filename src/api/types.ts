import type { Role, Section } from '@/domain/roles';
import type { JobStatus } from '@/domain/jobs';
import type { DocKind, Line } from '@/domain/billing';
import type { LeadOutcome } from '@/domain/leads';

export type Profile = {
  id: string; username: string; full_name: string; phone: string | null; role: Role; sections: Section[];
  active: boolean; must_change_password: boolean; created_at: string;
};
export type Attendance = {
  id: string; user_id: string; day: string; check_in_at: string; check_in_lat: number; check_in_lng: number;
  check_out_at: string | null; check_out_lat: number | null; check_out_lng: number | null;
};
export type Job = {
  id: string; job_no: number; customer_name: string; customer_phone: string; address: string | null; map_url: string | null;
  ac_brand: string | null; ac_type: string | null; ac_tonnage: string | null; job_type: string; scheduled_at: string | null;
  notes: string | null; technician_id: string | null; status: JobStatus; photos_required_reached: boolean;
  photos_required_complete: boolean; work_done: string[]; work_notes: string | null; parts_used: string | null;
  lead_id: string | null; created_at: string; updated_at: string;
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
};
export type Lead = {
  id: string; name: string; phone: string; area: string | null; source: string | null; notes: string | null;
  telecaller_id: string | null; status: 'new' | 'follow_up' | 'converted' | 'closed'; follow_up_on: string | null;
  last_called_at: string | null; converted_job_id: string | null; created_at: string;
};
export type LeadCall = { id: string; lead_id: string; by_user: string; at: string; outcome: LeadOutcome; note: string | null; follow_up_on: string | null };
export type ActivityRow = {
  id: number; at: string; actor_id: string | null; action: string; table_name: string | null; row_id: string | null;
  before: Record<string, unknown> | null; after: Record<string, unknown> | null;
};
