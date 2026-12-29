import { STATUS_LABEL, type JobStatus } from './jobs';
import { formatINR } from './money';

type Row = { action: string; table_name: string | null; row_id: string | null; before: Record<string, unknown> | null; after: Record<string, unknown> | null };

const LABEL: Record<string, string> = {
  name: 'Name', full_name: 'Name', customer_name: 'Customer', phone: 'Phone', customer_phone: 'Phone', alt_phone: 'Other phone', email: 'Email',
  address: 'Address', customer_address: 'Address', area: 'Location', map_url: 'Map link', notes: 'Notes', note: 'Note', ac_units: 'AC details',
  status: 'Status', scheduled_at: 'Job time', technician_name: 'Work done by', technician_id: 'Technician', telecaller_id: 'Telecaller',
  job_type: 'Work', total_paise: 'Total', paid_paise: 'Paid', payment_status: 'Payment', payment_mode: 'Paid by', discount_paise: 'Discount',
  rate_paise: 'Price', unit: 'Unit', active: 'Shown', amount_paise: 'Amount', category: 'Type', vendor: 'Shop', paid_by: 'Paid by',
  follow_up_on: 'Call back on', source: 'Source', role: 'Role', username: 'Login', sections: 'Access', doc_date: 'Bill date',
  valid_until: 'Valid until', cash_in_hand_paise: 'Cash in hand', check_in_at: 'Check-in', check_out_at: 'Check-out', day: 'Day',
  first_service_on: 'First service', first_service_amount_paise: 'First service amount', last_outcome: 'Last call', outcome: 'Result',
  work_notes: 'Work notes', parts_used: 'Parts used', reason: 'Reason', message: 'Message', last_offer_title: 'Last offer', no_marketing: "Don't message", title: 'Title', count: 'People', at: 'Time', cash: 'Cash in hand',
};
const MONEY = new Set(['total_paise', 'paid_paise', 'discount_paise', 'rate_paise', 'amount_paise', 'cash_in_hand_paise', 'first_service_amount_paise', 'cash']);
const TIME = new Set(['scheduled_at', 'check_in_at', 'check_out_at', 'at']);
const PERSON = new Set(['technician_id', 'telecaller_id', 'user_id']);
const PAY: Record<string, string> = { paid: 'Paid', partly_paid: 'Part paid', unpaid: 'Not paid', cash: 'Cash', upi: 'UPI', card: 'Card', bank: 'Bank' };
const LEAD_ST: Record<string, string> = { new: 'New', follow_up: 'Call back', converted: 'Confirmed', closed: 'Not interested', rescheduled: 'Call later', no_answer: 'Not picked' };

const when = (v: string) => new Date(v).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true });
const ymd = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v.slice(8, 10)}/${v.slice(5, 7)}/${v.slice(0, 4)}` : v);

/** One value in plain words. */
export function plain(key: string, v: unknown, names: Record<string, string>, table: string | null): string {
  if (v === null || v === undefined || v === '') return 'empty';
  if (MONEY.has(key)) return formatINR(Number(v));
  if (TIME.has(key)) return when(String(v));
  if (PERSON.has(key)) return names[String(v)] ?? 'someone';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (key === 'status') return (table === 'jobs' || table === 'job_events' ? STATUS_LABEL[v as JobStatus] : LEAD_ST[String(v)]) ?? String(v);
  if (key === 'payment_status' || key === 'payment_mode' || key === 'paid_by') return PAY[String(v)] ?? String(v);
  if (key === 'last_outcome' || key === 'outcome') return LEAD_ST[String(v)] ?? String(v);
  if (Array.isArray(v)) return v.length ? v.join(', ') : 'none';
  if (typeof v === 'object') return '…';
  return ymd(String(v));
}

/** What changed, as short lines like "Price: ₹ 3,000 → ₹ 3,500". Technical fields are left out. */
export function activityChanges(r: Row, names: Record<string, string>): string[] {
  const a = r.after ?? {};
  const b = r.before ?? {};
  const keys = Object.keys(LABEL).filter((k) => k in a || k in b);
  const out: string[] = [];
  if (r.action === 'insert' || !r.before) {
    for (const k of keys) if (a[k] !== null && a[k] !== undefined && a[k] !== '' && !(Array.isArray(a[k]) && !(a[k] as unknown[]).length)) out.push(`${LABEL[k]}: ${plain(k, a[k], names, r.table_name)}`);
    return out.slice(0, 12);
  }
  if (r.action === 'delete' || !r.after) {
    for (const k of keys) if (b[k] !== null && b[k] !== undefined && b[k] !== '') out.push(`${LABEL[k]} was ${plain(k, b[k], names, r.table_name)}`);
    return out.slice(0, 12);
  }
  for (const k of keys) {
    if (JSON.stringify(a[k] ?? null) === JSON.stringify(b[k] ?? null)) continue;
    out.push(`${LABEL[k]}: ${plain(k, b[k], names, r.table_name)} → ${plain(k, a[k], names, r.table_name)}`);
  }
  if (r.table_name === 'documents' && JSON.stringify(a.lines ?? null) !== JSON.stringify(b.lines ?? null)) out.push('Items on the bill changed');
  return out;
}

/** Where tapping an activity takes you: the bill, job, lead, customer or person it is about. */
export function activityLink(r: Row): { href: string; label: string } | null {
  const a = r.after ?? {};
  const b = r.before ?? {};
  const deleted = r.action === 'delete' || (!b.deleted_at && !!a.deleted_at);
  const id = r.row_id;
  const v = (k: string) => (a[k] ?? b[k]) as string | undefined;
  if (deleted && r.table_name !== 'profiles') return null;
  switch (r.table_name) {
    case 'documents': return id ? { href: `/bill/${id}`, label: v('kind') === 'quotation' ? 'Open quotation' : 'Open bill' } : null;
    case 'jobs': return id ? { href: `/admin/jobs/${id}`, label: 'Open job' } : null;
    case 'job_events': case 'photos': return v('job_id') ? { href: `/admin/jobs/${v('job_id')}`, label: 'Open job' } : null;
    case 'leads': return id ? { href: `/admin/leads/${id}`, label: 'Open lead' } : null;
    case 'lead_calls': return v('lead_id') ? { href: `/admin/leads/${v('lead_id')}`, label: 'Open lead' } : null;
    case 'customers': return id ? { href: `/admin/customers/${id}`, label: 'Open customer' } : null;
    case 'profiles': return id && !deleted ? { href: `/admin/users/${id}`, label: 'Open user' } : null;
    case 'attendance': return v('user_id') && v('day') ? { href: `/admin/staff/${v('user_id')}/${v('day')}`, label: 'Open that day' } : null;
    case 'advances': return v('user_id') ? { href: `/admin/staff/${v('user_id')}`, label: 'Open team member' } : null;
    case 'expenses': return { href: '/admin/expenses', label: 'Open expenses' };
    case 'rate_items': return { href: '/admin/rates', label: 'Open rate list' };
    default: return null;
  }
}
