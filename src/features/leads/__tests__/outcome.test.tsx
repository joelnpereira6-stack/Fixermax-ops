import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderScreen } from '@/test/render';

jest.mock('@/api/leads', () => ({ recordCall: jest.fn(async () => ({})) }));
import * as leads from '@/api/leads';
import { OutcomeSheet } from '../OutcomeSheet';

const R = leads as jest.Mocked<typeof leads>;
const lead = { id: 'l1', name: 'Anil Kumar' } as never;
beforeEach(() => jest.clearAllMocks());

test('Reschedule needs a date before it saves', async () => {
  await renderScreen(<OutcomeSheet lead={lead} visible onClose={jest.fn()} onSaved={jest.fn()} today={new Date('2026-12-22T10:00:00+05:30')} />);
  await fireEvent.press(screen.getByText('Reschedule'));
  await fireEvent.changeText(screen.getByLabelText('Call again on (YYYY-MM-DD)'), '');
  await fireEvent.press(screen.getByTestId('save-outcome'));
  expect(await screen.findByText(/Pick a date/)).toBeTruthy();
  expect(R.recordCall).not.toHaveBeenCalled();
});

test('No answer saves with tomorrow as the follow-up', async () => {
  const onSaved = jest.fn();
  await renderScreen(<OutcomeSheet lead={lead} visible onClose={jest.fn()} onSaved={onSaved} today={new Date('2026-12-22T10:00:00+05:30')} />);
  await fireEvent.press(screen.getByText('No answer'));
  await fireEvent.press(screen.getByTestId('save-outcome'));
  await waitFor(() => expect(R.recordCall).toHaveBeenCalledWith('l1', 'no_answer', null, '2026-12-23'));
  expect(onSaved).toHaveBeenCalled();
});

test('Converted saves with no follow-up and the note', async () => {
  await renderScreen(<OutcomeSheet lead={lead} visible onClose={jest.fn()} onSaved={jest.fn()} today={new Date('2026-12-22T10:00:00+05:30')} />);
  await fireEvent.press(screen.getByText('Converted'));
  await fireEvent.changeText(screen.getByLabelText('Note (optional)'), 'Wants 2 ACs serviced');
  await fireEvent.press(screen.getByTestId('save-outcome'));
  await waitFor(() => expect(R.recordCall).toHaveBeenCalledWith('l1', 'converted', 'Wants 2 ACs serviced', null));
});
