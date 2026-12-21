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
