import { formatINR, rupeesToPaise } from '../money';

test('formats rupees with Indian grouping', () => {
  expect(formatINR(200000)).toBe('₹ 2,000');
  expect(formatINR(12345600)).toBe('₹ 1,23,456');
  expect(formatINR(0)).toBe('₹ 0');
  expect(formatINR(150050)).toBe('₹ 1,500.50');
  expect(formatINR(-50000)).toBe('– ₹ 500');
});
test('parses typed rupee amounts to paise', () => {
  expect(rupeesToPaise('1,500')).toBe(150000);
  expect(rupeesToPaise('₹ 2,000')).toBe(200000);
  expect(rupeesToPaise('99.5')).toBe(9950);
  expect(rupeesToPaise('abc')).toBeNull();
  expect(rupeesToPaise('')).toBeNull();
  expect(rupeesToPaise('-5')).toBeNull();
});
