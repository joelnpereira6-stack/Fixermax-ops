import { followUpDate } from '../leads';

const day = (s: string) => new Date(s + 'T10:00:00');
const ymd = (d: Date | null) => (d ? `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` : null);

test('no answer follows up next day', () => {
  expect(ymd(followUpDate('no_answer', day('2026-12-21')))).toBe('2026-12-22');
  expect(ymd(followUpDate('no_answer', day('2026-12-31')))).toBe('2027-1-1');
});
test('reschedule uses the picked date and requires one', () => {
  expect(ymd(followUpDate('rescheduled', day('2026-12-21'), day('2026-12-24')))).toBe('2026-12-24');
  expect(() => followUpDate('rescheduled', day('2026-12-21'))).toThrow('Pick a date');
});
test('converted and closed need no follow-up', () => {
  expect(followUpDate('converted', day('2026-12-21'))).toBeNull();
  expect(followUpDate('closed', day('2026-12-21'))).toBeNull();
});
