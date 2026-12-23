import { activityChanges, activityLink } from '../activityDetails';

const names = { u1: 'Rahul', u2: 'Anoop' };
const row = (o: object) => ({ action: 'update', table_name: 'documents', row_id: 'd1', before: null, after: null, ...o });

test('edits read as plain lines, no code', () => {
  const r = row({ before: { total_paise: 300000, payment_status: 'unpaid', updated_at: 'x', customer_id: 'c1' }, after: { total_paise: 350000, payment_status: 'paid', updated_at: 'y', customer_id: 'c1' } });
  expect(activityChanges(r, names)).toEqual(['Total: ₹ 3,000 → ₹ 3,500', 'Payment: Not paid → Paid']);
});
test('a technician change shows names, a job status shows its label', () => {
  const r = row({ table_name: 'jobs', before: { technician_id: 'u1', status: 'accepted' }, after: { technician_id: 'u2', status: 'assigned' } });
  expect(activityChanges(r, names)).toEqual(['Status: Accepted → Assigned', 'Technician: Rahul → Anoop']);
});
test('a new record lists its main details', () => {
  expect(activityChanges(row({ action: 'insert', table_name: 'leads', after: { name: 'Meera', phone: '9847012345', area: 'Pattom', id: 'x' } }), names))
    .toEqual(['Name: Meera', 'Phone: 9847012345', 'Location: Pattom']);
});
test('tapping opens the related bill, job, lead or day', () => {
  expect(activityLink(row({}))).toEqual({ href: '/bill/d1', label: 'Open bill' });
  expect(activityLink(row({ table_name: 'lead_calls', after: { lead_id: 'l9' } }))?.href).toBe('/admin/leads/l9');
  expect(activityLink(row({ table_name: 'attendance', after: { user_id: 'u1', day: '2026-12-24' } }))?.href).toBe('/admin/staff/u1/2026-12-24');
  expect(activityLink(row({ action: 'delete', before: { number: 'FX-1' } }))).toBeNull();
});
