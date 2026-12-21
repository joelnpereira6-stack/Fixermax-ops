import { authorize, validateRequest, toEmail } from './logic';

const admin = { role: 'main_admin' as const, sections: [] };
const mgrTeam = { role: 'manager' as const, sections: ['team' as const] };
const mgrLeads = { role: 'manager' as const, sections: ['leads' as const] };
const tech = { role: 'technician' as const, sections: [] };

test('main admin can manage everyone', () => {
  expect(authorize(admin, 'create', 'manager')).toBe(true);
  expect(authorize(admin, 'set_active', 'technician')).toBe(true);
});
test('manager with Team can manage technicians only', () => {
  expect(authorize(mgrTeam, 'create', 'technician')).toBe(true);
  expect(authorize(mgrTeam, 'reset_password', 'technician')).toBe(true);
  expect(authorize(mgrTeam, 'create', 'telecaller')).toBe(false);
  expect(authorize(mgrTeam, 'create', 'manager')).toBe(false);
  expect(authorize(mgrTeam, 'set_active', 'main_admin')).toBe(false);
});
test('manager with Leads can manage telecallers only', () => {
  expect(authorize(mgrLeads, 'create', 'telecaller')).toBe(true);
  expect(authorize(mgrLeads, 'create', 'technician')).toBe(false);
});
test('a manager can never change roles or access (update)', () => {
  expect(authorize(mgrTeam, 'update', 'technician')).toBe(false);
});
test('staff cannot manage logins', () => {
  expect(authorize(tech, 'create', 'technician')).toBe(false);
});
test('create requests are checked', () => {
  const ok = { op: 'create', username: 'rahul.tech', password: 'Strong#123', full_name: 'Rahul', role: 'technician', sections: [] };
  expect(validateRequest(ok)).toEqual({ ok: true });
  expect(validateRequest({ ...ok, password: 'short' })).toEqual({ ok: false, error: 'Password must be at least 8 characters' });
  expect(validateRequest({ ...ok, username: 'Bad Name' })).toEqual({ ok: false, error: 'Username: 3-30 small letters, numbers, dot or underscore' });
  expect(validateRequest({ ...ok, role: 'boss' })).toEqual({ ok: false, error: 'Unknown role' });
  expect(validateRequest({ ...ok, full_name: ' ' })).toEqual({ ok: false, error: 'Name is required' });
  expect(validateRequest({ ...ok, role: 'manager', sections: ['jobs', 'money'] })).toEqual({ ok: false, error: 'Unknown section: money' });
  expect(validateRequest({ op: 'nuke' })).toEqual({ ok: false, error: 'Unknown operation' });
});
test('username to email matches the app', () => {
  expect(toEmail(' Rahul.Tech ')).toBe('rahul.tech@users.fixermax.app');
});
