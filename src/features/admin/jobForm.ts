export type JobFormValues = { customer_name: string; customer_phone: string; technician_id: string; date: string; time: string };
export type JobFormErrors = Partial<Record<keyof JobFormValues, string>>;

export function validateJob(v: JobFormValues): JobFormErrors {
  const e: JobFormErrors = {};
  if (!v.customer_name.trim()) e.customer_name = 'Enter the customer name';
  if (v.customer_phone.replace(/\D/g, '').slice(-10).length !== 10) e.customer_phone = 'Enter a 10-digit phone number';
  if (!v.technician_id) e.technician_id = 'Pick a technician';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date) || Number.isNaN(Date.parse(v.date))) e.date = 'Use YYYY-MM-DD';
  if (v.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v.time)) e.time = 'Use HH:MM (24-hour)';
  return e;
}

/** Date + time typed in India time -> ISO (UTC). No time means 9:00 AM. */
export function toScheduledISO(date: string, time: string): string {
  const [h, m] = (time || '09:00').split(':').map(Number);
  const [y, mo, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h, m) - 330 * 60000).toISOString();
}
