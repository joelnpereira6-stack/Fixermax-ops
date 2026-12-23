import type { SalesReport } from '@/api/edits';
import { formatINR } from '@/domain/money';
import type { Report } from '@/pdf/reportHtml';
import type { Bar } from './BarChart';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dmy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
export const monthName = (m: string) => `${MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
export const MODE: Record<string, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', bank: 'Bank', 'not paid': 'Not paid yet' };

/** Daily bars when the period has them (up to ~3 months), otherwise monthly bars. */
export function barsFor(r: SalesReport): Bar[] {
  if (r.by_day) return r.by_day.map((d) => ({ key: d.d, label: String(Number(d.d.slice(8, 10))), full: dmy(d.d), billed: d.billed, collected: d.collected, bills: d.bills }));
  return r.by_month.map((m) => ({ key: m.m, label: MONTHS[Number(m.m.slice(5, 7)) - 1], full: monthName(m.m), billed: m.billed, collected: m.collected, bills: m.bills }));
}

/** Change against the period just before, e.g. "+12%". Null when there is nothing to compare. */
export function changePct(now: number, before: number): string | null {
  if (!before) return null;
  const p = Math.round(((now - before) / before) * 100);
  return `${p > 0 ? '+' : ''}${p}%`;
}

export function salesPdf(r: SalesReport, period: string): Report {
  const t = r.totals;
  const byTime = r.by_day && r.by_day.length > 1
    ? r.by_day.filter((d) => d.bills).map((d) => [dmy(d.d), String(d.bills), formatINR(d.billed), formatINR(d.collected)])
    : r.by_month.map((m) => [monthName(m.m), String(m.bills), formatINR(m.billed), formatINR(m.collected)]);
  return {
    title: 'Sales report',
    period,
    summary: [['Billed', formatINR(t.billed)], ['Collected', formatINR(t.collected)], ['Pending', formatINR(t.pending)], ['Bills', String(t.bills)], ['Average bill', formatINR(t.avg)]],
    columns: [{ label: r.by_day && r.by_day.length > 1 ? 'Day' : 'Month' }, { label: 'Bills', right: true }, { label: 'Billed', right: true }, { label: 'Collected', right: true }],
    rows: byTime,
    sections: [
      { title: 'By technician', columns: [{ label: 'Technician' }, { label: 'Bills', right: true }, { label: 'Billed', right: true }, { label: 'Collected', right: true }],
        rows: r.by_tech.map((x) => [x.name, String(x.bills), formatINR(x.billed), formatINR(x.collected)]) },
      { title: 'Top services', columns: [{ label: 'Service / item' }, { label: 'Qty', right: true }, { label: 'Amount', right: true }],
        rows: r.by_item.map((x) => [x.item, String(Number(x.qty)), formatINR(Number(x.amount))]) },
      { title: 'Payments received', columns: [{ label: 'Mode' }, { label: 'Bills', right: true }, { label: 'Amount', right: true }],
        rows: r.by_mode.map((x) => [MODE[x.mode] ?? x.mode, String(x.bills), formatINR(x.amount)]) },
      { title: 'Where customers came from', columns: [{ label: 'Source' }, { label: 'Bills', right: true }, { label: 'Billed', right: true }],
        rows: r.by_source.map((x) => [x.source, String(x.bills), formatINR(x.billed)]) },
    ],
    note: `${t.paid_bills} paid, ${t.unpaid_bills} not fully paid · ${r.quotations.count} quotations worth ${formatINR(r.quotations.amount)} · deleted bills are not counted.`,
  };
}
