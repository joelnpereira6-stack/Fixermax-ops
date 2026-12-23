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
  expect(activityText(row({ action: 'insert', table_name: 'lead_calls', after: { outcome: 'rescheduled', follow_up_on: '2026-12-23' } }), names)).toBe('Rahul logged a call: Call later (2026-12-23)');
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

describe('new actions read as plain sentences', () => {
  const names = { a: 'Joel', t: 'Rahul' };
  const row = (o: object) => ({ action: 'update', actor_id: 'a', table_name: null, before: null, after: null, ...o }) as never;
  test('removal (soft delete) of a bill, job, lead, expense, customer', () => {
    expect(activityText(row({ table_name: 'documents', before: { kind: 'invoice', number: 'FXM-0007', deleted_at: null }, after: { kind: 'invoice', number: 'FXM-0007', deleted_at: '2026-12-23' } }), names)).toBe('Joel deleted invoice FXM-0007');
    expect(activityText(row({ table_name: 'expenses', before: { category: 'petrol', amount_paise: 30000, deleted_at: null }, after: { category: 'petrol', amount_paise: 30000, deleted_at: 'x' } }), names)).toBe('Joel deleted a petrol expense of ₹ 300');
  });
  test('user removed', () => {
    expect(activityText(row({ table_name: 'profiles', before: { full_name: 'Rahul', deleted_at: null }, after: { full_name: 'Rahul', deleted_at: 'x' } }), names)).toBe('Joel removed user Rahul');
  });
  test('expense, advance, Meta lead and bill technician change', () => {
    expect(activityText(row({ action: 'insert', actor_id: 't', table_name: 'expenses', after: { category: 'purchase', amount_paise: 120000 } }), names)).toBe('Rahul added a purchase expense of ₹ 1,200');
    expect(activityText(row({ action: 'insert', table_name: 'advances', after: { amount_paise: 200000, user_id: 't' } }), names)).toBe('Joel gave Rahul an advance of ₹ 2,000');
    expect(activityText(row({ action: 'insert', actor_id: null, table_name: 'leads', after: { name: 'Faseela', meta_lead_id: 'm1', meta_form: 'AC Dec' } }), names)).toBe('New Meta lead Faseela (AC Dec)');
    expect(activityText(row({ table_name: 'documents', before: { number: 'FXM-1', kind: 'invoice', technician_name: 'Anoop' }, after: { number: 'FXM-1', kind: 'invoice', technician_name: 'Rahul' } }), names)).toBe('Joel changed who did the work on FXM-1: Anoop → Rahul');
  });
});

test('rate list changes read clearly', () => {
  expect(activityText(row({ action: 'update', actor_id: 'u2', table_name: 'rate_items', before: { name: 'Gas refill', rate_paise: 300000, active: true, sort: 1, unit: 'Per AC' }, after: { name: 'Gas refill', rate_paise: 350000, active: true, sort: 1, unit: 'Per AC' } }), names))
    .toBe('Joel changed rate Gas refill: ₹ 3,000 → ₹ 3,500');
  expect(activityText(row({ action: 'delete', actor_id: 'u2', table_name: 'rate_items', before: { name: 'Old item', rate_paise: 50000 } }), names)).toBe('Joel deleted rate Old item (₹ 500)');
});

test('re-opened day', () => {
  expect(activityText(row({ action: 'reopen_day', actor_id: 'u2', table_name: 'attendance', before: { user_id: 'u1', day: '2026-12-23', cash_in_hand_paise: 50000 }, after: {} }), names))
    .toMatch(/^Joel re-opened .+'s day 2026-12-23 \(cash entered was ₹ 500\)$/);
});

test('new actions read as sentences', () => {
  expect(activityText(row({ action: 'office_check_in', actor_id: 'u2', table_name: 'attendance', after: { user_id: 'u1' } }), names)).toBe('Joel checked in Rahul (missed check-in)');
  expect(activityText(row({ action: 'alert_sent', actor_id: 'u2', table_name: 'user_notices', after: { title: 'Please check in', count: 3 } }), names)).toBe('Joel sent the alert "Please check in" to 3 people');
  expect(activityText(row({ action: 'job_step_back', actor_id: 'u2', before: { status: 'completed', job_no: 1004 }, after: { status: 'reached_site', job_no: 1004 } }), names)).toBe('Joel undid a step on job #FX-1004: Completed → On site');
});
