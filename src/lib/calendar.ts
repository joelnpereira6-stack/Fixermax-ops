/** Weeks (Sunday first) for a month 'YYYY-MM'; empty cells are null, others 'YYYY-MM-DD'. */
export function monthGrid(month: string): (string | null)[][] {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells: (string | null)[] = Array(first.getUTCDay()).fill(null);
  for (let d = 1; d <= days; d++) cells.push(`${month}-${String(d).padStart(2, '0')}`);
  while (cells.length % 7) cells.push(null);
  const weeks: (string | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** Start and end of a day in India time, as UTC ISO strings. */
export function dayRangeIST(day: string): { from: string; to: string } {
  const from = new Date(`${day}T00:00:00+05:30`);
  return { from: from.toISOString(), to: new Date(from.getTime() + 86400000).toISOString() };
}

export const monthLabel = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** "Today, 23 Dec", "Tomorrow, 24 Dec", otherwise "Fri, 25 Dec 2026". */
export function fmtPicked(day: string, today: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  const short = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  if (day === today) return `Today, ${short}`;
  if (day === addDays(today, 1)) return `Tomorrow, ${short}`;
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace(/^(\w+) /, '$1, ');
}

/** Date 'YYYY-MM-DD' + time 'HH:MM' in India time → ISO moment. */
export const combineIST = (day: string, time: string) => new Date(`${day}T${time}:00+05:30`).toISOString();

/** An ISO time → India date (YYYY-MM-DD) and time (HH:MM). */
export const splitIST = (iso: string) => {
  const t = new Date(new Date(iso).getTime() + 330 * 60000).toISOString();
  return { day: t.slice(0, 10), time: t.slice(11, 16) };
};
