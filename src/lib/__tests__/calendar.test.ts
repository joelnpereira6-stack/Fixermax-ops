import { monthGrid, shiftMonth, dayRangeIST } from '../calendar';

test('December 2026 starts on a Tuesday (Sunday-first grid)', () => {
  const g = monthGrid('2026-12');
  expect(g[0].slice(0, 3)).toEqual([null, null, '2026-12-01']);
  expect(g.flat().filter(Boolean)).toHaveLength(31);
  expect(g.every((w) => w.length === 7)).toBe(true);
  expect(g[g.length - 1].includes('2026-12-31')).toBe(true);
});
test('February in a leap year has 29 days', () => {
  expect(monthGrid('2028-02').flat().filter(Boolean)).toHaveLength(29);
});
test('moving between months crosses years', () => {
  expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  expect(shiftMonth('2027-01', -1)).toBe('2026-12');
});
test('a day in India time as a UTC range', () => {
  expect(dayRangeIST('2026-12-22')).toEqual({ from: '2026-12-21T18:30:00.000Z', to: '2026-12-22T18:30:00.000Z' });
});

import { addDays, fmtPicked, combineIST } from '../calendar';
test('add days across month and year ends', () => {
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
});
test('picked dates read naturally', () => {
  expect(fmtPicked('2026-12-25', '2026-12-23')).toBe('Fri, 25 Dec 2026');
  expect(fmtPicked('2026-12-23', '2026-12-23')).toBe('Today, 23 Dec');
  expect(fmtPicked('2026-12-24', '2026-12-23')).toBe('Tomorrow, 24 Dec');
});
test('a date and a time in India become one exact moment', () => {
  expect(combineIST('2026-12-24', '10:30')).toBe('2026-12-24T05:00:00.000Z');
});
