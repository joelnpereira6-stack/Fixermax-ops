import { documentHtml, type PdfDoc } from '../documentHtml';

const base: PdfDoc = {
  kind: 'invoice', number: 'FXM-0001', date: '2026-12-22',
  customer: { name: 'Omega', phone: '9847012345', address: 'Kazhakuttam, Trivandrum' },
  lines: [
    { description: 'AC installation charge', unit: 'Per AC', qty: 1, ratePaise: 200000 },
    { description: 'AC copper pipe (5/8 + 3/8)', unit: 'Per metre', qty: 3.5, ratePaise: 220000 },
  ],
  discountPaise: 0, gstPercent: null,
};

test('invoice shows number, totals in rupees and Fixermax details', () => {
  const html = documentHtml(base);
  expect(html).toContain('INVOICE');
  expect(html).toContain('FXM-0001');
  expect(html).toContain('₹ 9,700');
  expect(html).toContain('>7,700<'); // line amount, column header carries the ₹
  expect(html).toContain('Managed by Doopzy Technologies LTD');
  expect(html).toContain('89215 88369');
  expect(html).toContain('89436 68824');
  expect(html).toContain('Kazhakuttam');
  expect(html).toContain('22/12/2026');
});

test('customer text is escaped so it cannot break the page', () => {
  const html = documentHtml({ ...base, customer: { ...base.customer, name: '<b>x</b> & "y"' } });
  expect(html).toContain('&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;');
  expect(html).not.toContain('<b>x</b>');
});

test('no GST row when GST is off; GST row when on', () => {
  expect(documentHtml(base)).not.toMatch(/GST \d/);
  const withGst = documentHtml({ ...base, gstPercent: 18 });
  expect(withGst).toContain('GST 18%');
  expect(withGst).toContain('₹ 1,746');
  expect(withGst).toContain('₹ 11,446');
});

test('quotation shows its own title, validity and estimated total', () => {
  const html = documentHtml({ ...base, kind: 'quotation', number: 'FXM-Q-0001', validUntil: '2027-01-05' });
  expect(html).toContain('QUOTATION');
  expect(html).toContain('Valid until');
  expect(html).toContain('05/01/2027');
  expect(html).toContain('Estimated total');
});

test('paid invoices show amount paid and balance', () => {
  const html = documentHtml({ ...base, payment: { status: 'partly_paid', mode: 'upi', paidPaise: 500000 } });
  expect(html).toContain('Amount paid');
  expect(html).toContain('₹ 5,000');
  expect(html).toContain('Balance due');
  expect(html).toContain('₹ 4,700');
  expect(html).toContain('UPI');
});
