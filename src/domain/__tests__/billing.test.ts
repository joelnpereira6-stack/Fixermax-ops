import { docNumber, totals, Line } from '../billing';

const L = (qty: number, ratePaise: number): Line => ({ description: 'x', unit: 'u', qty, ratePaise });

test('totals add qty × rate in paise', () => {
  const t = totals([L(1, 200000), L(3.5, 220000)], 0, null);
  expect(t).toEqual({ subtotal: 970000, discount: 0, gst: 0, total: 970000 });
});
test('GST applies after discount, rounded half up', () => {
  const t = totals([L(1, 200000), L(3.5, 220000)], 0, 18);
  expect(t.gst).toBe(174600);
  expect(t.total).toBe(1144600);
  const d = totals([L(1, 1001)], 0, 18); // 180.18 -> 180
  expect(d.gst).toBe(180);
  const half = totals([L(1, 250)], 0, 18); // 45
  expect(half.gst).toBe(45);
});
test('discount cannot exceed subtotal and is never negative', () => {
  expect(totals([L(1, 100000)], 150000, null).total).toBe(0);
  expect(totals([L(1, 100000)], -500, null).discount).toBe(0);
});
test('fractional quantities round each line to whole paise', () => {
  expect(totals([L(0.333, 1000)], 0, null).subtotal).toBe(333);
});
test('document numbers', () => {
  expect(docNumber('invoice', 1)).toBe('FXM-0001');
  expect(docNumber('quotation', 42)).toBe('FXM-Q-0042');
  expect(docNumber('quotation', 12345)).toBe('FXM-Q-12345');
});
