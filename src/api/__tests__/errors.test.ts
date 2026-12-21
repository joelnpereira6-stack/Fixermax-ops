import { toAppError } from '../errors';

test('network failures are offline', () => {
  expect(toAppError(new TypeError('Network request failed')).code).toBe('offline');
  expect(toAppError(new TypeError('Failed to fetch')).code).toBe('offline');
});
test('duplicates are conflicts', () => {
  expect(toAppError({ code: '23505', message: 'duplicate key' }).code).toBe('conflict');
});
test('disabled accounts are inactive, other refusals forbidden', () => {
  expect(toAppError({ code: '42501', message: 'Your account is disabled' }).code).toBe('inactive');
  expect(toAppError({ code: '42501', message: 'permission denied for table jobs' }).code).toBe('forbidden');
});
test('database rule messages reach the user as written', () => {
  const e = toAppError({ code: 'P0001', message: 'Add at least one photo for this step' });
  expect(e.code).toBe('rule');
  expect(e.message).toBe('Add at least one photo for this step');
});
test('anything else is unknown with a friendly message', () => {
  const e = toAppError(new Error('boom'));
  expect(e.code).toBe('unknown');
  expect(e.message).toBe('Something went wrong. Please try again.');
});
