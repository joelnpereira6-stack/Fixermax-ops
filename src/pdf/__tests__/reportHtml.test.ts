import { reportHtml } from '../reportHtml';

const base = {
  title: 'Expense report', period: '01/12/2026 – 22/12/2026',
  summary: [['Total', '₹ 1,200'], ['Entries', '3']] as [string, string][],
  columns: [{ label: 'Date' }, { label: 'Person' }, { label: 'Amount (₹)', right: true }],
  rows: [['22/12/2026', 'Rahul <tech>', '350']],
};

test('report uses the Fixermax letterhead, title, period, summary and table', () => {
  const html = reportHtml(base);
  expect(html).toContain('aria-label="Fixermax"');
  expect(html).toContain('EXPENSE REPORT');
  expect(html).toContain('01/12/2026 – 22/12/2026');
  expect(html).toContain('Doopzy Technologies');
  expect(html).toContain('<th class="r">Amount (₹)</th>');
  expect(html).toContain('Rahul &lt;tech&gt;');
});
test('wide tables print in landscape', () => {
  const wide = { ...base, columns: Array.from({ length: 8 }, (_, i) => ({ label: `C${i}` })), rows: [Array(8).fill('x')] };
  expect(reportHtml(wide)).toContain('size:A4 landscape');
  expect(reportHtml(base)).toContain('size:A4;');
});
test('empty report says so', () => {
  expect(reportHtml({ ...base, rows: [] })).toContain('Nothing to show for this period');
});

import { documentHtml } from '../documentHtml';
test('every bill shows its number, customer, date, who did the work and who made it', () => {
  const html = documentHtml({ kind: 'invoice', number: 'FXM-0007', date: '2026-12-23', customer: { name: 'APG Residency' }, lines: [{ description: 'AC service', qty: 1, ratePaise: 150000, unit: 'Per AC' }] as never,
    discountPaise: 0, gstPercent: null, technician: 'Rahul', billedBy: { name: 'Divya', role: 'telecaller', at: '2026-12-23T10:35:00Z' } });
  expect(html).toContain('FXM-0007');
  expect(html).toContain('APG Residency');
  expect(html).toContain('23/12/2026');
  expect(html).toContain('Service by: Rahul');
  expect(html).toMatch(/Bill made by <b>Divya<\/b> \(Telecaller\) · 23\/12\/2026, 4:05 pm/i);
});
