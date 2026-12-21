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
