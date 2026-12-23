import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderScreen } from '@/test/render';

jest.mock('@/session/SessionProvider', () => ({ useMe: () => require('@/test/render').fakeMe, useSession: () => ({ onError: jest.fn(), profile: require('@/test/render').fakeMe }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() }, useLocalSearchParams: () => ({}) }));
jest.mock('@/features/admin/useLive', () => ({ useLive: jest.fn() }));
const lead = (o: object) => ({ id: 'l1', name: 'Anil Kumar', phone: '9847012345', area: 'Kazhakuttam', status: 'new', follow_up_on: null, last_called_at: null, last_outcome: null, last_tags: [],
  received_at: '2026-12-24T03:00:00Z', created_at: '2026-12-24T03:00:00Z', notes: null, source: 'Sheet', telecaller_id: null, customer_id: 'c1', meta_lead_id: null, ...o });
jest.mock('@/api/leads', () => ({
  listLeads: jest.fn(async () => [
    lead({}),
    lead({ id: 'l2', name: 'Bina', phone: '9746000111', area: 'Pattom', status: 'converted', last_called_at: '2026-12-24T04:00:00Z', last_outcome: 'converted' }),
    lead({ id: 'l3', name: 'Chandran', phone: '9895000222', area: 'Ulloor', status: 'closed', last_called_at: '2026-12-24T04:00:00Z', last_outcome: 'closed' }),
  ]),
  markCalled: jest.fn(async () => undefined), staffNames: jest.fn(async () => []), listTechnicians: jest.fn(async () => [{ id: 't2', full_name: 'Anoop' }]),
  recordCall: jest.fn(), setLeadName: jest.fn(), convertLead: jest.fn(),
}));
jest.mock('@/api/edits', () => ({
  updateJobDetails: jest.fn(async () => ({})), sendAlert: jest.fn(async () => 1), officeCheckIn: jest.fn(async () => ({})), officeCheckOut: jest.fn(),
  addLead: jest.fn(async () => ({ id: 'l9', existing: false })),
}));
jest.mock('@/api/users', () => ({ listUsers: jest.fn(async () => []), listStaff: jest.fn(async () => []) }));
import * as E from '@/api/edits';
import { LeadsBoard } from '../leads/LeadsBoard';
import { JobEditSheet } from '../jobs/JobEditSheet';
import { AlertSheet } from '../team/AlertSheet';
import { OfficeAttendance } from '../team/OfficeAttendance';

const Ed = E as jest.Mocked<typeof E>;
beforeEach(() => jest.clearAllMocks());

test('leads: big tabs with counts; Confirmed and Not interested have their own tabs', async () => {
  await renderScreen(<LeadsBoard detailHref={(id) => `/x/${id}`} />);
  expect(await screen.findByLabelText('New, 1')).toBeTruthy();
  expect(screen.getByLabelText('Confirmed, 1')).toBeTruthy();
  expect(screen.getByLabelText('Not interested, 1')).toBeTruthy();
  expect(screen.getByText('NEW')).toBeTruthy();
  expect(screen.getByText('98470 12345')).toBeTruthy();
  expect(screen.getByText('Kazhakuttam')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('tab-confirmed'));
  expect(await screen.findByText('Bina')).toBeTruthy();
});

test('leads: search by part of the number or place finds across every tab', async () => {
  await renderScreen(<LeadsBoard detailHref={(id) => `/x/${id}`} />);
  await screen.findByText('Anil Kumar');
  await fireEvent.changeText(screen.getByTestId('lead-search'), 'ullo');
  expect(await screen.findByText('Chandran')).toBeTruthy();
  expect(screen.queryByText('Anil Kumar')).toBeNull();
  await fireEvent.changeText(screen.getByTestId('lead-search'), '000 111');
  expect(await screen.findByText('Bina')).toBeTruthy();
});

test('edit job: only the changed fields are sent', async () => {
  const job = { id: 'j1', job_no: 1004, customer_name: 'Faseela', customer_phone: '9847012345', address: 'Pattom', map_url: null, job_type: 'Service', notes: null, scheduled_at: null, technician_id: null } as never;
  await renderScreen(<JobEditSheet job={job} techs={[]} visible onClose={jest.fn()} />);
  await fireEvent.changeText(screen.getByTestId('job-edit-address'), 'TC 12/3, Pattom');
  await fireEvent.changeText(screen.getByTestId('job-edit-phone'), '98470 55555');
  await fireEvent.press(screen.getByTestId('save-job-edit'));
  await waitFor(() => expect(Ed.updateJobDetails).toHaveBeenCalledWith('j1', { customer_phone: '98470 55555', address: 'TC 12/3, Pattom' }));
});

test('alert one person with a ready message', async () => {
  await renderScreen(<AlertSheet visible onClose={jest.fn()} userId="t1" name="Rahul" />);
  await fireEvent.press(screen.getByText('Please give the bill update'));
  await fireEvent.press(screen.getByTestId('send-alert'));
  await waitFor(() => expect(Ed.sendAlert).toHaveBeenCalledWith(['t1'], 'Please give the bill update', ''));
});

test('office check-in for a past day at a picked time', async () => {
  await renderScreen(<OfficeAttendance userId="t1" name="Rahul" day="2026-12-20" a={null} />);
  await fireEvent.press(screen.getByTestId('office-check-in'));
  await fireEvent.changeText(screen.getByTestId('office-time'), '09:15');
  await fireEvent.press(screen.getByTestId('save-office-attendance'));
  await waitFor(() => expect(Ed.officeCheckIn).toHaveBeenCalledWith('t1', '2026-12-20', '2026-12-20T03:45:00.000Z'));
});
