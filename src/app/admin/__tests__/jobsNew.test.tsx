import { fireEvent, screen } from '@testing-library/react-native';
import { renderScreen } from '@/test/render';

jest.mock('@/session/SessionProvider', () => ({ useMe: () => ({ ...require('@/test/render').fakeMe, role: 'main_admin' }), useSession: () => ({ onError: jest.fn() }) }));
jest.mock('@/api/users', () => ({ listStaff: jest.fn(async () => [{ id: 't1', full_name: 'Rahul', role: 'technician' }]) }));
jest.mock('@/api/jobs', () => ({ createJob: jest.fn() }));
import * as jobs from '@/api/jobs';
import NewJob from '../jobs/new';

test('missing technician and phone: errors shown and nothing saved', async () => {
  await renderScreen(<NewJob />);
  await fireEvent.changeText(await screen.findByLabelText('Customer name'), 'Omega');
  await fireEvent.press(screen.getByTestId('save-job'));
  expect(await screen.findByText('Pick a technician')).toBeTruthy();
  expect(screen.getByText('Enter a 10-digit phone number')).toBeTruthy();
  expect(jobs.createJob).not.toHaveBeenCalled();
});
