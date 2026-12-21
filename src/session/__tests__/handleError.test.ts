import { AppError } from '@/api/errors';
import { handleAppError } from '../handleError';

test('a disabled account is signed out with a message', async () => {
  const signOut = jest.fn(async () => undefined);
  const toast = jest.fn();
  await handleAppError(new AppError('inactive', 'Your account is disabled. Contact the admin.'), { signOut, toast });
  expect(signOut).toHaveBeenCalledTimes(1);
  expect(toast).toHaveBeenCalledWith('Your account is disabled. Contact the admin.', 'error');
});
test('other errors only show the message', async () => {
  const signOut = jest.fn(async () => undefined);
  const toast = jest.fn();
  await handleAppError(new AppError('rule', 'Add at least one photo for this step'), { signOut, toast });
  expect(signOut).not.toHaveBeenCalled();
  expect(toast).toHaveBeenCalledWith('Add at least one photo for this step', 'error');
});

import { shouldSignOut } from '../handleError';
test('re-check signs out only when the account is gone or disabled, never when offline', () => {
  expect(shouldSignOut(new AppError('inactive', 'x'))).toBe(true);
  expect(shouldSignOut(new AppError('rule', 'Not found. It may have been removed.'))).toBe(true);
  expect(shouldSignOut(new AppError('offline', 'x'))).toBe(false);
  expect(shouldSignOut(new AppError('unknown', 'x'))).toBe(false);
});
