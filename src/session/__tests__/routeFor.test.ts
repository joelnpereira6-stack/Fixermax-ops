import { routeFor } from '../routeFor';

const p = (role: string, extra: object = {}) => ({ role, must_change_password: false, active: true, ...extra }) as never;

test('each role lands on its home', () => {
  expect(routeFor(p('technician'))).toBe('/tech/today');
  expect(routeFor(p('telecaller'))).toBe('/calls');
  expect(routeFor(p('manager'))).toBe('/admin');
  expect(routeFor(p('main_admin'))).toBe('/admin');
});
test('first sign-in must change the password', () => {
  expect(routeFor(p('technician', { must_change_password: true }))).toBe('/change-password');
});
test('disabled or signed out goes to login', () => {
  expect(routeFor(p('technician', { active: false }))).toBe('/login');
  expect(routeFor(null)).toBe('/login');
});
