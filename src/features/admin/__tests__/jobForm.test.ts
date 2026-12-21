import { validateJob, toScheduledISO } from '../jobForm';

const ok = { customer_name: 'Omega', customer_phone: '98470 12345', technician_id: 't1', date: '2026-12-23', time: '10:30' };

test('a complete job passes', () => {
  expect(validateJob(ok)).toEqual({});
});
test('missing technician and phone are reported per field', () => {
  expect(validateJob({ ...ok, technician_id: '', customer_phone: '' })).toEqual({ technician_id: 'Pick a technician', customer_phone: 'Enter a 10-digit phone number' });
});
test('bad date or time is reported', () => {
  expect(validateJob({ ...ok, date: '23-12-2026' }).date).toBe('Use YYYY-MM-DD');
  expect(validateJob({ ...ok, time: '25:00' }).time).toBe('Use HH:MM (24-hour)');
});
test('date and time are India time', () => {
  expect(toScheduledISO('2026-12-23', '10:30')).toBe('2026-12-23T05:00:00.000Z');
  expect(toScheduledISO('2026-12-23', '')).toBe('2026-12-23T03:30:00.000Z');
});
