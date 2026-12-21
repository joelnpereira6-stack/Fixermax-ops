import { activityText } from '../activityText';

const names = { u1: 'Rahul', u2: 'Joel' };
const row = (o: object) => ({ id: 1, at: '2026-12-22T09:00:00Z', actor_id: 'u1', action: 'update', table_name: 'jobs', row_id: 'j', before: null, after: null, ...o });

test('job status change', () => {
  expect(activityText(row({ before: { job_no: 1024, status: 'accepted', customer_name: 'Omega' }, after: { job_no: 1024, status: 'reached_site', customer_name: 'Omega' } }), names))
    .toBe('Rahul moved job #FX-1024 (Omega): Accepted → On site');
});
test('job created and other job edits', () => {
  expect(activityText(row({ action: 'insert', actor_id: 'u2', after: { job_no: 1027, customer_name: 'Anil' } }), names)).toBe('Joel created job #FX-1027 for Anil');
  expect(activityText(row({ actor_id: 'u2', before: { job_no: 1027, status: 'assigned', notes: null }, after: { job_no: 1027, status: 'assigned', notes: 'x' } }), names)).toBe('Joel edited job #FX-1027');
});
test('bills, leads, check-ins, deletes and logins', () => {
  expect(activityText(row({ action: 'insert', table_name: 'documents', after: { kind: 'invoice', number: 'FXM-0041', customer_name: 'Omega', total_paise: 1408000 } }), names))
    .toBe('Rahul made invoice FXM-0041 for Omega · ₹ 14,080');
  expect(activityText(row({ action: 'insert', table_name: 'leads', actor_id: 'u2', after: { name: 'Anil Kumar' } }), names)).toBe('Joel added lead Anil Kumar');
  expect(activityText(row({ action: 'insert', table_name: 'lead_calls', after: { outcome: 'rescheduled', follow_up_on: '2026-12-23' } }), names)).toBe('Rahul logged a call: Reschedule (2026-12-23)');
  expect(activityText(row({ action: 'insert', table_name: 'attendance' }), names)).toBe('Rahul checked in');
  expect(activityText(row({ table_name: 'attendance', before: { check_out_at: null }, after: { check_out_at: '2026-12-22T12:00:00Z' } }), names)).toBe('Rahul checked out');
  expect(activityText(row({ action: 'delete', actor_id: 'u2', table_name: 'leads', before: { name: 'Test entry' } }), names)).toBe('Joel deleted lead Test entry');
  expect(activityText(row({ action: 'sign_in', table_name: null }), names)).toBe('Rahul signed in');
  expect(activityText(row({ action: 'admin_create', actor_id: 'u2', table_name: 'profiles', after: { username: 'arun.tech', role: 'technician' } }), names)).toBe('Joel created login arun.tech (Technician)');
  expect(activityText(row({ action: 'admin_set_active', actor_id: 'u2', table_name: 'profiles', after: { active: false } }), names)).toBe('Joel disabled a login');
});
test('unknown people show as Someone', () => {
  expect(activityText(row({ actor_id: 'zz', action: 'sign_in', table_name: null }), names)).toBe('Someone signed in');
});
