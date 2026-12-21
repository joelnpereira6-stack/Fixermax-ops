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
