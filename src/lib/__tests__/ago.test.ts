import { ago } from '../ago';
const now = new Date('2026-12-23T10:30:00Z');
test('short "time ago" like Meta shows', () => {
  expect(ago('2026-12-23T10:29:40Z', now)).toBe('just now');
  expect(ago('2026-12-23T10:04:00Z', now)).toBe('26 min ago');
  expect(ago('2026-12-23T07:30:00Z', now)).toBe('3 hrs ago');
  expect(ago('2026-12-23T09:30:00Z', now)).toBe('1 hr ago');
  expect(ago('2026-12-21T10:00:00Z', now)).toBe('2 days ago');
  expect(ago('2026-12-01T10:00:00Z', now)).toBe('01/12/2026');
});
