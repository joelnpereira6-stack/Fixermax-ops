import { STATUS_LABEL, type JobStatus } from './jobs';
import { OUTCOME_LABEL, type LeadOutcome } from './leads';
import { ROLE_LABEL, type Role } from './roles';
import { formatINR } from './money';

type Row = { action: string; actor_id: string | null; table_name: string | null; before: Record<string, unknown> | null; after: Record<string, unknown> | null };
const s = (v: unknown) => (v == null ? '' : String(v));

/** One plain sentence per activity-log row. */
export function activityText(r: Row, names: Record<string, string>): string {
  const who = (r.actor_id && names[r.actor_id]) || 'Someone';
  const a = r.after ?? {};
  const b = r.before ?? {};
  switch (r.action) {
    case 'sign_in': return `${who} signed in`;
    case 'sign_out': return `${who} signed out`;
    case 'pdf_shared': return `${who} shared a PDF`;
    case 'admin_create': return `${who} created login ${s(a.username)} (${ROLE_LABEL[a.role as Role] ?? s(a.role)})`;
    case 'admin_reset_password': return `${who} reset a password`;
    case 'admin_set_active': return `${who} ${a.active ? 'enabled' : 'disabled'} a login`;
    case 'admin_update': return `${who} changed a user's details or access`;
    case 'job_step_back': return `${who} undid a step on job #FX-${s(b.job_no)}: ${STATUS_LABEL[b.status as JobStatus] ?? s(b.status)} → ${STATUS_LABEL[a.status as JobStatus] ?? s(a.status)}`;
    case 'reopen_lead': return `${who} re-opened lead ${s(b.name)}`;
    case 'office_check_in': return `${who} checked in ${names[s(a.user_id)] ?? 'a team member'} (missed check-in)`;
    case 'office_check_out': return `${who} checked out ${names[s(a.user_id)] ?? 'a team member'} (missed check-out)`;
    case 'alert_sent': return `${who} sent the alert "${s(a.title)}" to ${s(a.count)} ${Number(a.count) === 1 ? 'person' : 'people'}`;
    case 'export_customers': return `${who} exported ${s(a.count)} billed customers`;
    case 'reopen_day': return `${who} re-opened ${(b.user_id && names[s(b.user_id)]) || 'a'}${b.user_id && names[s(b.user_id)] ? "'s" : ''} day ${s(b.day)}${b.cash_in_hand_paise != null ? ` (cash entered was ${formatINR(Number(b.cash_in_hand_paise))})` : ''}`;
  }
  const t = r.table_name;
  const removed = r.action === 'update' && !b.deleted_at && !!a.deleted_at;
  if (removed) {
    if (t === 'profiles') return `${who} removed user ${s(b.full_name)}`;
    if (t === 'expenses') return `${who} deleted a ${s(b.category)} expense of ${formatINR(Number(b.amount_paise ?? 0))}`;
    const what = t === 'jobs' ? `job #FX-${s(b.job_no)}` : t === 'documents' ? `${s(b.kind)} ${s(b.number)}` : t === 'leads' ? `lead ${s(b.name)}` : t === 'offers' ? `the offer "${s(b.title)}"` : t === 'customers' ? `customer ${s(b.name)}` : (t ?? 'a record');
    return `${who} deleted ${what}`;
  }
  if (t === 'expenses') {
    if (r.action === 'insert') return `${who} added a ${a.company ? 'company ' : ''}${s(a.category)} expense of ${formatINR(Number(a.amount_paise ?? 0))}`;
    return `${who} ${r.action === 'delete' ? 'deleted' : 'edited'} an expense`;
  }
  if (t === 'advances') {
    const p = r.action === 'delete' ? b : a;
    return r.action === 'insert'
      ? `${who} gave ${names[s(a.user_id)] ?? 'a technician'} an advance of ${formatINR(Number(a.amount_paise ?? 0))}`
      : `${who} ${r.action === 'delete' ? 'deleted' : 'edited'} an advance of ${formatINR(Number(p.amount_paise ?? 0))}`;
  }
  if (t === 'rate_items') {
    if (r.action === 'delete') return `${who} deleted rate ${s(b.name)} (${formatINR(Number(b.rate_paise ?? 0))})`;
    if (r.action === 'insert') return `${who} added rate ${s(a.name)} · ${formatINR(Number(a.rate_paise ?? 0))}`;
    if (a.rate_paise !== b.rate_paise) return `${who} changed rate ${s(a.name)}: ${formatINR(Number(b.rate_paise ?? 0))} → ${formatINR(Number(a.rate_paise ?? 0))}`;
    if (a.active !== b.active) return `${who} ${a.active ? 'showed' : 'hid'} rate ${s(a.name)}`;
    if (a.sort !== b.sort && a.name === b.name && a.unit === b.unit) return `${who} reordered the rate list`;
    return `${who} edited rate ${s(a.name)}`;
  }
  if (t === 'customers') return r.action === 'insert' ? `New customer ${s(a.name)}` : `${who} updated customer ${s(a.name)}`;
  if (r.action === 'settings_saved') return `${who} changed the Meta / notification settings`;
  if (r.action === 'delete') {
    const what = t === 'jobs' ? `job #FX-${s(b.job_no)}` : t === 'documents' ? `${s(b.kind)} ${s(b.number)}` : t === 'leads' ? `lead ${s(b.name)}` : (t ?? 'a record');
    return `${who} deleted ${what}`;
  }
  if (t === 'jobs') {
    if (r.action === 'insert') return `${who} created job #FX-${s(a.job_no)} for ${s(a.customer_name)}`;
    if (a.status !== b.status) {
      return `${who} moved job #FX-${s(a.job_no)} (${s(a.customer_name)}): ${STATUS_LABEL[b.status as JobStatus] ?? s(b.status)} → ${STATUS_LABEL[a.status as JobStatus] ?? s(a.status)}`;
    }
    if (a.technician_id !== b.technician_id) return `${who} reassigned job #FX-${s(a.job_no)}`;
    return `${who} edited job #FX-${s(a.job_no)}`;
  }
  if (t === 'documents') {
    if (r.action === 'insert') return `${who} made ${s(a.kind)} ${s(a.number)} for ${s(a.customer_name)} · ${formatINR(Number(a.total_paise ?? 0))}`;
    if (a.payment_status !== b.payment_status) return `${who} recorded a payment on ${s(a.number)}`;
    if (a.technician_name !== b.technician_name) return `${who} changed who did the work on ${s(a.number)}: ${s(b.technician_name) || 'none'} → ${s(a.technician_name) || 'none'}`;
    return `${who} edited ${s(a.kind)} ${s(a.number)}`;
  }
  if (t === 'leads') {
    if (r.action === 'insert') return a.meta_lead_id && !r.actor_id ? `New Meta lead ${s(a.name)}${a.meta_form ? ` (${s(a.meta_form)})` : ''}` : `${who} added lead ${s(a.name)}`;
    if (a.last_offer_at && a.last_offer_at !== b.last_offer_at && !(b.last_offer_at && String(a.last_offer_at) < String(b.last_offer_at))) return `${who} opened WhatsApp for ${s(a.name)} with the offer "${s(a.last_offer_title)}"`;
    if ('no_marketing' in b && a.no_marketing !== b.no_marketing) return `${who} ${a.no_marketing ? 'set' : 'removed'} "Don't message" on lead ${s(a.name)}`;
    if (a.telecaller_id !== b.telecaller_id) return `${who} reassigned lead ${s(a.name)}`;
    return `${who} updated lead ${s(a.name)}`;
  }
  if (t === 'offers') return `${who} ${r.action === 'insert' ? 'added' : 'edited'} the offer "${s(a.title)}"`;
  if (t === 'lead_calls') return `${who} logged a call: ${OUTCOME_LABEL[a.outcome as LeadOutcome] ?? s(a.outcome)}${a.follow_up_on ? ` (${s(a.follow_up_on)})` : ''}`;
  if (t === 'attendance') return r.action === 'insert' ? `${who} checked in` : a.check_out_at && !b.check_out_at ? `${who} checked out` : `${who} updated attendance`;
  if (t === 'photos') return `${who} added a photo`;
  if (t === 'profiles') return `${who} changed a user profile`;
  if (t === 'job_events') return `${who} recorded a job step`;
  return `${who} ${r.action} ${t ?? ''}`.trim();
}
