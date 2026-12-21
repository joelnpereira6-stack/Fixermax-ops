const TZ = 'Asia/Kolkata';
export const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TZ }).toUpperCase();
export const fmtDay = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: TZ });
export const fmtDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: TZ });
export const fmtLongDay = (d = new Date()) => d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
export function greeting(d = new Date()): string {
  const h = Number(d.toLocaleString('en-IN', { hour: 'numeric', hour12: false, timeZone: TZ }));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
/** ISO date (YYYY-MM-DD) in India time. */
export function istDate(d = new Date()): string {
  return new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 10);
}
