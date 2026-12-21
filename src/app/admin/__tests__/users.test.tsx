import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderScreen } from '@/test/render';

const mockMe = { current: { ...require('@/test/render').fakeMe, role: 'main_admin' } };
jest.mock('@/session/SessionProvider', () => ({ useMe: () => mockMe.current, useSession: () => ({ onError: jest.fn(), profile: mockMe.current }) }));
jest.mock('@/api/users', () => ({ ...jest.requireActual('@/api/users'), adminUsers: jest.fn(async () => ({ user_id: 'new1' })), listUsers: jest.fn(async () => []) }));
jest.mock('@/api/activity', () => ({ listActivity: jest.fn(async () => []) }));
import * as users from '@/api/users';
import NewUser from '../users/new';
import Activity from '../activity';

beforeEach(() => { jest.clearAllMocks(); mockMe.current = { ...require('@/test/render').fakeMe, role: 'main_admin' }; });

test('access switches appear only when creating a manager', async () => {
  await renderScreen(<NewUser />);
  await fireEvent.press(await screen.findByText('Technician'));
  expect(screen.queryByText('Quotations')).toBeNull();
  await fireEvent.press(screen.getByText('Manager'));
  expect(await screen.findByText('Quotations')).toBeTruthy();
});

test('creating a login shows the temporary password once', async () => {
  await renderScreen(<NewUser />);
  await fireEvent.press(await screen.findByText('Technician'));
  await fireEvent.changeText(screen.getByLabelText('Full name'), 'Arun');
  await fireEvent.changeText(screen.getByLabelText('Username'), 'arun.tech');
  await fireEvent.press(screen.getByTestId('create-user'));
  await waitFor(() => expect(users.adminUsers).toHaveBeenCalledWith(expect.objectContaining({ op: 'create', username: 'arun.tech', role: 'technician', sections: [] })));
  expect(await screen.findByText('Login created')).toBeTruthy();
  expect(screen.getByTestId('temp-password').props.children).toMatch(/^[A-Za-z0-9]{10}$/);
});

test('a manager cannot open the activity log', async () => {
  mockMe.current = { ...require('@/test/render').fakeMe, role: 'manager', sections: ['jobs', 'team'] };
  await renderScreen(<Activity />);
  expect(await screen.findByText('No access')).toBeTruthy();
});
