import type { Attendance, Doc, Expense, Lead } from '@/api/types';
import type { MonthSummary } from '@/api/attendance';
import { formatINR } from '@/domain/money';
import { incentiveFor } from '@/domain/incentive';
import type { Report } from '@/pdf/reportHtml';

const dmy = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split('-'); return `${d}/${m}/${y}`; };
const dayIST = (iso: string) => dmy(new Date(new Date(iso).getTime() + 330 * 60000).toISOString());
const time = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' }).toUpperCase();
const amt = (p: number) => formatINR(p).replace('₹ ', '');
const MODE: Record<string, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', bank: 'Bank' };
const CAT: Record<string, string> = { petrol: 'Petrol', purchase: 'Purchase', other: 'Other' };
const PAY: Record<string, string> = { paid: 'Paid', partly_paid: 'Part paid', unpaid: 'Not paid' };
const LEAD: Record<string, string> = { new: 'New', follow_up: 'Follow-up', converted: 'Converted', closed: 'Closed' };

export function expensesReport(list: Expense[], names: Record<string, string>, period: string): Report {
  const sum = (f: (e: Expense) => boolean) => list.filter(f).reduce((s, e) => s + e.amount_paise, 0);
  return {
    title: 'Expense report', period,
    summary: [['Total', formatINR(sum(() => true))], ['Petrol', formatINR(sum((e) => e.category === 'petrol'))], ['Purchase', formatINR(sum((e) => e.category === 'purchase'))],
      ['Other', formatINR(sum((e) => e.category === 'other'))], ['Company', formatINR(sum((e) => e.company))]],
    columns: [{ label: 'Date' }, { label: 'Person' }, { label: 'Type' }, { label: 'Paid by' }, { label: 'Shop / vendor' }, { label: 'Note' }, { label: 'Amount (₹)', right: true }],
    rows: list.map((e) => [dmy(e.day), e.company ? 'Company' : names[e.user_id ?? ''] ?? 'Staff', CAT[e.category], MODE[e.paid_by], e.vendor ?? '', e.note ?? '', amt(e.amount_paise)]),
  };
}

export function attendanceReport(list: Attendance[], names: Record<string, string>, period: string): Report {
  const mins = (a: Attendance) => (a.check_out_at ? Math.round((+new Date(a.check_out_at) - +new Date(a.check_in_at)) / 60000) : 0);
  const totalCash = list.reduce((s, a) => s + (a.cash_in_hand_paise ?? 0), 0);
  return {
    title: 'Attendance and cash', period,
    summary: [['Check-ins', String(list.length)], ['People', String(new Set(list.map((a) => a.user_id)).size)], ['Cash declared', formatINR(totalCash)]],
    columns: [{ label: 'Date' }, { label: 'Name' }, { label: 'In' }, { label: 'Out' }, { label: 'Hours' }, { label: 'Cash in hand (₹)', right: true }],
    rows: list.map((a) => [dmy(a.day), names[a.user_id] ?? 'Staff', time(a.check_in_at), a.check_out_at ? time(a.check_out_at) : 'Not checked out',
      a.check_out_at ? `${Math.floor(mins(a) / 60)}h ${mins(a) % 60}m` : '', a.cash_in_hand_paise != null ? amt(a.cash_in_hand_paise) : '']),
  };
}

export function billsReport(list: Pick<Doc, 'number' | 'doc_date' | 'customer_name' | 'customer_phone' | 'total_paise' | 'paid_paise' | 'payment_status' | 'payment_mode'>[], period: string): Report {
  const billed = list.reduce((s, d) => s + d.total_paise, 0);
  const got = list.reduce((s, d) => s + Math.min(d.paid_paise, d.total_paise), 0);
  return {
    title: 'Bills report', period,
    summary: [['Billed', formatINR(billed)], ['Received', formatINR(got)], ['Balance', formatINR(billed - got)], ['Bills', String(list.length)]],
    columns: [{ label: 'Bill no.' }, { label: 'Date' }, { label: 'Customer' }, { label: 'Phone' }, { label: 'Status' }, { label: 'Mode' }, { label: 'Total (₹)', right: true }, { label: 'Paid (₹)', right: true }],
    rows: list.map((d) => [d.number, dmy(d.doc_date), d.customer_name, d.customer_phone ?? '', PAY[d.payment_status], d.payment_mode ? MODE[d.payment_mode] : '', amt(d.total_paise), amt(d.paid_paise)]),
  };
}

export function leadsReport(list: Pick<Lead, 'name' | 'phone' | 'area' | 'source' | 'status' | 'telecaller_id' | 'follow_up_on' | 'created_at'>[], names: Record<string, string>, period: string): Report {
  const count = (s: string) => String(list.filter((l) => l.status === s).length);
  return {
    title: 'Leads report', period,
    summary: [['Leads', String(list.length)], ['New', count('new')], ['Follow-up', count('follow_up')], ['Converted', count('converted')], ['Closed', count('closed')]],
    columns: [{ label: 'Added' }, { label: 'Name' }, { label: 'Phone' }, { label: 'Area' }, { label: 'Source' }, { label: 'Telecaller' }, { label: 'Status' }, { label: 'Call again' }],
    rows: list.map((l) => [dayIST(l.created_at), l.name, l.phone, l.area ?? '', l.source ?? '', names[l.telecaller_id ?? ''] ?? '', LEAD[l.status], l.follow_up_on ? dmy(l.follow_up_on) : '']),
  };
}

export function jobsReport(list: { job_no: number; created_at: string; customer_name: string; address: string | null; job_type: string; status: string; technician_id: string | null; work_done: string[] }[], names: Record<string, string>, period: string): Report {
  const done = list.filter((j) => ['completed', 'billed'].includes(j.status)).length;
  return {
    title: 'Jobs report', period,
    summary: [['Jobs', String(list.length)], ['Done', String(done)], ['Open', String(list.filter((j) => ['assigned', 'accepted', 'reached_site'].includes(j.status)).length)], ['Cancelled', String(list.filter((j) => j.status === 'cancelled').length)]],
    columns: [{ label: 'Job' }, { label: 'Date' }, { label: 'Customer' }, { label: 'Place' }, { label: 'Type' }, { label: 'Technician' }, { label: 'Status' }, { label: 'Work done' }],
    rows: list.map((j) => [`#${j.job_no}`, dayIST(j.created_at), j.customer_name, j.address ?? '', j.job_type, names[j.technician_id ?? ''] ?? '', j.status.replace('_', ' '), (j.work_done ?? []).join(', ')]),
  };
}

/** Before salary: each technician's days worked, billing, incentive (daily slabs added up), advances and expenses. */
export function salaryReport(people: { name: string; month: Pick<MonthSummary, 'totals' | 'days'> }[], period: string): Report {
  const rows = people.map(({ name, month: m }) => {
    const incentive = m.days.reduce((s, d) => s + incentiveFor(d.collection_paise), 0);
    return { name, t: m.totals, incentive };
  });
  const tot = (f: (r: (typeof rows)[number]) => number) => rows.reduce((s, r) => s + f(r), 0);
  return {
    title: 'Salary sheet', period,
    summary: [['Technicians', String(rows.length)], ['Billed', formatINR(tot((r) => r.t.collection_paise))], ['Incentive', formatINR(tot((r) => r.incentive))], ['Advances', formatINR(tot((r) => r.t.advances_paise))]],
    columns: [{ label: 'Technician' }, { label: 'Days worked', right: true }, { label: 'Days off', right: true }, { label: 'Jobs done', right: true }, { label: 'Billed (₹)', right: true },
      { label: 'Incentive (₹)', right: true }, { label: 'Advances (₹)', right: true }, { label: 'Expenses (₹)', right: true }],
    rows: rows.map((r) => [r.name, String(r.t.worked_days), String(r.t.days_so_far - r.t.worked_days), String(r.t.jobs_done), amt(r.t.collection_paise), amt(r.incentive), amt(r.t.advances_paise), amt(r.t.expenses_paise)]),
    note: 'Incentive per day: ₹4,000 billed → ₹300 · ₹5,000 → ₹400 · ₹6,000 → ₹500 · ₹8,000 → ₹600 · ₹10,000 → ₹850. Deduct advances when paying salary.',
  };
}
