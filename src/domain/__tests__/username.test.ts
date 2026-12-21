import { isValidUsername, usernameToEmail } from '../username';

test('usernames map to an internal email', () => {
  expect(usernameToEmail(' Rahul.Tech ')).toBe('rahul.tech@users.fixermax.app');
});
test('username rules', () => {
  expect(isValidUsername('rahul.tech')).toBe(true);
  expect(isValidUsername('ab')).toBe(false);
  expect(isValidUsername('has space')).toBe(false);
  expect(isValidUsername('UPPER')).toBe(false);
  expect(isValidUsername('a'.repeat(31))).toBe(false);
});
