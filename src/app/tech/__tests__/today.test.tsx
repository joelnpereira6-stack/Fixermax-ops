import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderScreen, fakeMe } from '@/test/render';

jest.mock('@/session/SessionProvider', () => ({ useMe: () => require('@/test/render').fakeMe, useSession: () => ({ onError: jest.fn() }) }));
jest.mock('@/api/attendance', () => ({ myAttendanceToday: jest.fn(), checkIn: jest.fn(), checkOut: jest.fn(),
  daySummary: jest.fn(async () => ({ collection_paise: 450000, bills: 2, expenses_paise: 0 })) }));
jest.mock('@/api/jobs', () => ({ listMyJobs: jest.fn(async () => []) }));
jest.mock('@/api/expenses', () => ({ listExpenses: jest.fn(async () => []), addExpense: jest.fn() }));
jest.mock('@/features/tracking/tracker', () => ({
  markPoint: jest.fn(), startTracking: jest.fn(async () => ({ background: true })), stopTracking: jest.fn(async () => undefined),
  watchWhileOpen: jest.fn(async () => undefined), flushPoints: jest.fn(async () => undefined) }));
jest.mock('@/lib/location', () => {
  const actual = jest.requireActual('@/lib/location');
  return { ...actual, getFix: jest.fn(), placeName: jest.fn(async () => 'Kazhakuttam, Thiruvananthapuram') };
});
import * as att from '@/api/attendance';
import * as loc from '@/lib/location';
import Today from '../today';

const A = att as jest.Mocked<typeof att>;
const L = loc as jest.Mocked<typeof loc>;
void fakeMe;

beforeEach(() => jest.clearAllMocks());

test('shows the Check in button before checking in, then the checked-in strip', async () => {
  A.myAttendanceToday.mockResolvedValueOnce(null).mockResolvedValue({ id: 'a', check_in_at: '2026-12-22T03:32:00Z', check_out_at: null } as never);
  L.getFix.mockResolvedValue({ lat: 8.56, lng: 76.88, accuracy: 10 });
  A.checkIn.mockResolvedValue({} as never);
  await renderScreen(<Today />);
  const btn = await screen.findByTestId('check-in');
  await fireEvent.press(btn);
  await waitFor(() => expect(A.checkIn).toHaveBeenCalledWith(8.56, 76.88));
  expect(await screen.findByText(/Checked in at/)).toBeTruthy();
});

test('location turned off: nothing is saved and the person is told how to fix it', async () => {
  A.myAttendanceToday.mockResolvedValue(null);
  L.getFix.mockRejectedValue(new loc.LocationError('denied'));
  await renderScreen(<Today />);
  await fireEvent.press(await screen.findByTestId('check-in'));
  expect(await screen.findByText(/Allow location in your phone settings/)).toBeTruthy();
  expect(A.checkIn).not.toHaveBeenCalled();
});

test('shows today\'s incentive level from the day\'s billing', async () => {
  A.myAttendanceToday.mockResolvedValue(null);
  await renderScreen(<Today />);
  expect(await screen.findByTestId('incentive-card')).toBeTruthy();
  expect(screen.getByText(/Bill ₹ 500 more to unlock ₹ 400/)).toBeTruthy();
});

test('check-out asks for cash in hand and sends it in paise', async () => {
  A.myAttendanceToday.mockResolvedValue({ id: 'a', check_in_at: '2026-12-22T03:32:00Z', check_out_at: null } as never);
  L.getFix.mockResolvedValue({ lat: 8.56, lng: 76.88, accuracy: 10 });
  A.checkOut.mockResolvedValue({} as never);
  await renderScreen(<Today />);
  await fireEvent.press(await screen.findByTestId('check-out'));
  await fireEvent.press(await screen.findByTestId('confirm-check-out'));
  expect(await screen.findByText(/Enter the cash you have now/)).toBeTruthy();
  expect(A.checkOut).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByTestId('cash-in-hand'), '1,540');
  await fireEvent.press(screen.getByTestId('confirm-check-out'));
  await waitFor(() => expect(A.checkOut).toHaveBeenCalledWith(8.56, 76.88, 154000));
});
