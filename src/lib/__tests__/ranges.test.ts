import { rangeFor } from '../ranges';

const now = new Date('2026-12-22T06:00:00Z'); // Tuesday 22 Dec, 11:30 IST
test('today, yesterday, this week (from Monday) and this month in India time', () => {
  expect(rangeFor('today', now)).toEqual({ from: '2026-12-22', to: '2026-12-22' });
  expect(rangeFor('yesterday', now)).toEqual({ from: '2026-12-21', to: '2026-12-21' });
  expect(rangeFor('week', now)).toEqual({ from: '2026-12-21', to: '2026-12-22' });
  expect(rangeFor('month', now)).toEqual({ from: '2026-12-01', to: '2026-12-22' });
  expect(rangeFor('last_month', now)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
});
test('just after midnight India time is already the next day', () => {
  expect(rangeFor('today', new Date('2026-12-22T18:45:00Z'))).toEqual({ from: '2026-12-23', to: '2026-12-23' });
});
