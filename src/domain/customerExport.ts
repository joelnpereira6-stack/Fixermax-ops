import type { BilledCustomer } from '@/api/edits';

export type ExportKind = 'numbers' | 'contact' | 'full';
const rupees = (p: number) => (p / 100).toFixed(2);
const dmy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** One CSV cell: quoted when needed. Phones are kept as text so Excel shows all 10 digits. */
export function cell(v: unknown, asText = false): string {
  const s = v == null ? '' : String(v);
  const t = asText && s ? `="${s}"` : s;
  return /[",\n\r]/.test(t) && !asText ? `"${t.replace(/"/g, '""')}"` : t;
}

/** Billed customers as CSV (opens in Excel / Google Sheets). */
export function customersCsv(list: BilledCustomer[], kind: ExportKind): string {
  const head: string[] = kind === 'numbers' ? ['Phone']
    : kind === 'contact' ? ['Name', 'Phone', 'Location']
    : ['Name', 'Phone', 'Other phone', 'Email', 'Location', 'Address', 'Google Maps', 'AC details', 'How they found us', 'Bills', 'Total billed (₹)', 'Total paid (₹)', 'First bill', 'Last bill', 'Services'];
  const rows = list.map((c) => {
    if (kind === 'numbers') return [cell(c.phone, true)];
    const loc = c.area ?? c.address ?? '';
    if (kind === 'contact') return [cell(c.name), cell(c.phone, true), cell(loc)];
    return [cell(c.name), cell(c.phone, true), cell(c.alt_phone, true), cell(c.email), cell(c.area), cell(c.address), cell(c.map_url), cell(c.ac_units), cell(c.source),
      String(c.bills), rupees(c.billed), rupees(c.paid), dmy(c.first_bill), dmy(c.last_bill), cell(c.services)];
  });
  return '\uFEFF' + [head.join(','), ...rows.map((r) => r.join(','))].join('\r\n') + '\r\n';
}

/** Plain list of numbers, one per line, e.g. for a WhatsApp broadcast. Each number once. */
export const numbersText = (list: BilledCustomer[]) => [...new Set(list.map((c) => c.phone))].join('\n');
