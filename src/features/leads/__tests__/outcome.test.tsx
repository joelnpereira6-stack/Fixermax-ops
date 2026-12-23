import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderScreen } from '@/test/render';
import * as Leads from '@/api/leads';
import { OutcomeSheet } from '../OutcomeSheet';

jest.mock('@/api/leads', () => ({
  recordCall: jest.fn(async () => ({})), setLeadName: jest.fn(async () => ({})), convertLead: jest.fn(async () => ({})),
  listTechnicians: jest.fn(async () => [{ id: 't1', full_name: 'Rahul' }]),
}));
const L = jest.mocked(Leads);
const lead = { id: 'l1', name: 'Faseela' };
const today = new Date('2026-12-22T10:00:00+05:30');
beforeEach(() => jest.clearAllMocks());

test('saving without choosing an outcome asks for one', async () => {
  await renderScreen(<OutcomeSheet lead={lead} visible onClose={jest.fn()} onSaved={jest.fn()} today={today} />);
  await fireEvent.press(screen.getByTestId('save-outcome'));
  expect(await screen.findByText('Choose how the call went')).toBeTruthy();
  expect(L.recordCall).not.toHaveBeenCalled();
});

test('call later uses the picked day (tomorrow by default)', async () => {
  const onSaved = jest.fn();
  await renderScreen(<OutcomeSheet lead={lead} visible onClose={jest.fn()} onSaved={onSaved} today={today} />);
  await fireEvent.press(screen.getByTestId('outcome-rescheduled'));
  await fireEvent.press(screen.getByText('Next week'));
  await fireEvent.press(screen.getByTestId('save-outcome'));
  await waitFor(() => expect(L.recordCall).toHaveBeenCalledWith('l1', 'rescheduled', null, '2026-12-29', []));
  expect(onSaved).toHaveBeenCalledWith({ outcome: 'rescheduled', booked: false });
});

test('no answer moves it to tomorrow', async () => {
  await renderScreen(<OutcomeSheet lead={lead} visible onClose={jest.fn()} onSaved={jest.fn()} today={today} />);
  await fireEvent.press(screen.getByTestId('outcome-no_answer'));
  await fireEvent.press(screen.getByTestId('save-outcome'));
  await waitFor(() => expect(L.recordCall).toHaveBeenCalledWith('l1', 'no_answer', null, '2026-12-23', []));
});

test('confirmed books the job for the chosen technician, day and time (India time)', async () => {
  const onSaved = jest.fn();
  await renderScreen(<OutcomeSheet lead={lead} visible onClose={jest.fn()} onSaved={onSaved} today={today} />);
  await fireEvent.press(screen.getByTestId('outcome-converted'));
  await fireEvent.press(await screen.findByText('Rahul'));
  await fireEvent.press(screen.getByText('11 AM'));
  await fireEvent.press(screen.getByTestId('save-outcome'));
  await waitFor(() => expect(L.convertLead).toHaveBeenCalledWith('l1', 't1', '2026-12-23T05:30:00.000Z'));
  expect(L.recordCall).toHaveBeenCalledWith('l1', 'converted', null, null, []);
  expect(onSaved).toHaveBeenCalledWith({ outcome: 'converted', booked: true });
});

test('tags and the customer name are saved with the call', async () => {
  const onSaved = jest.fn();
  await renderScreen(<OutcomeSheet lead={{ id: 'l2', name: 'Unknown' }} visible onClose={jest.fn()} onSaved={onSaved} today={today} />);
  expect(screen.getByTestId('lead-name').props.value).toBe('');
  await fireEvent.changeText(screen.getByTestId('lead-name'), 'Meera Nair');
  await fireEvent.press(screen.getByTestId('outcome-no_answer'));
  await fireEvent.press(screen.getByText('Busy'));
  await fireEvent.press(screen.getByText('Switched off'));
  await fireEvent.press(screen.getByText('Busy'));
  await fireEvent.press(screen.getByTestId('save-outcome'));
  await waitFor(() => expect(L.recordCall).toHaveBeenCalledWith('l2', 'no_answer', null, '2026-12-23', ['Switched off']));
  expect(L.setLeadName).toHaveBeenCalledWith('l2', 'Meera Nair');
});

test('save & bill saves the call and asks to open a bill', async () => {
  const onSaved = jest.fn();
  await renderScreen(<OutcomeSheet lead={lead} visible onClose={jest.fn()} onSaved={onSaved} today={today} />);
  await fireEvent.press(screen.getByTestId('outcome-rescheduled'));
  await fireEvent.press(screen.getByTestId('save-bill'));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ outcome: 'rescheduled', booked: false, bill: true }));
  expect(L.setLeadName).not.toHaveBeenCalled();
});
