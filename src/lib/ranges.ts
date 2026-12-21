import { istDate } from './dates';

export type RangeKey = 'today' | 'yesterday' | 'week' | 'month' | 'last_month';
export const RANGE_LABEL: Record<RangeKey, string> = { today: 'Today', yesterday: 'Yesterday', week: 'This week', month: 'This month', last_month: 'Last month' };

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Date range (inclusive, YYYY-MM-DD, India time). Weeks start on Monday. */
export function rangeFor(key: RangeKey, now = new Date()): { from: string; to: string } {
  const today = istDate(now);
  if (key === 'today') return { from: today, to: today };
  if (key === 'yesterday') { const y = addDays(today, -1); return { from: y, to: y }; }
  if (key === 'week') {
    const dow = (new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
    return { from: addDays(today, -dow), to: today };
  }
  const first = `${today.slice(0, 7)}-01`;
  if (key === 'month') return { from: first, to: today };
  const lastPrev = addDays(first, -1);
  return { from: `${lastPrev.slice(0, 7)}-01`, to: lastPrev };
}
