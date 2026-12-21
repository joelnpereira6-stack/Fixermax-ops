import { waLink, indianMobile } from '../whatsapp';

test('normalises Indian numbers to 91 + 10 digits', () => {
  expect(indianMobile('98470 12345')).toBe('919847012345');
  expect(indianMobile('+91-9847012345')).toBe('919847012345');
  expect(indianMobile('09847012345')).toBe('919847012345');
  expect(indianMobile('12345')).toBeNull();
  expect(indianMobile(null)).toBeNull();
});
test('builds a wa.me link with the message encoded', () => {
  expect(waLink('9847012345', 'Bill FXM-0001: ₹2,000')).toBe('https://wa.me/919847012345?text=Bill%20FXM-0001%3A%20%E2%82%B92%2C000');
  expect(waLink('9847012345')).toBe('https://wa.me/919847012345');
  expect(waLink('bad')).toBeNull();
});
