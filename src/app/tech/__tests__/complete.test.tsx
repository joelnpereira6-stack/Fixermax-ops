import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderScreen } from '@/test/render';

jest.mock('@/session/SessionProvider', () => ({ useSession: () => ({ onError: jest.fn() }) }));
jest.mock('@/api/jobs', () => ({ getMyJob: jest.fn(), jobEvents: jest.fn(async () => []), setJobStatus: jest.fn() }));
jest.mock('@/api/photos', () => ({ listPhotos: jest.fn(async () => []), photoUrls: jest.fn(async () => ({})), uploadPhoto: jest.fn(async () => ({})) }));
jest.mock('@/lib/location', () => ({ ...jest.requireActual('@/lib/location'), getFix: jest.fn(async () => ({ lat: 8.5, lng: 76.9, accuracy: 9 })) }));
import * as jobs from '@/api/jobs';
import { AppError } from '@/api/errors';
import CompleteJob from '../jobs/[id]/complete';

const J = jobs as jest.Mocked<typeof jobs>;
const job = (over: object = {}) => ({ id: 'job-1', job_no: 1024, customer_name: 'Omega', status: 'reached_site', photos_required_complete: false, created_at: '2026-12-22T00:00:00Z', ...over }) as never;

beforeEach(() => { jest.clearAllMocks(); require('@/api/authStorage').authStorage.clear(); });

test('required photos: submitting with none shows a message and saves nothing', async () => {
  J.getMyJob.mockResolvedValue(job({ photos_required_complete: true }));
  await renderScreen(<CompleteJob />);
  await fireEvent.press(await screen.findByText('Installation'));
  await fireEvent.press(screen.getByTestId('submit-work'));
  expect(await screen.findByText('Add at least one photo of the finished work')).toBeTruthy();
  expect(J.setJobStatus).not.toHaveBeenCalled();
});

test('no network: the notes stay and Retry is offered', async () => {
  J.getMyJob.mockResolvedValue(job());
  J.setJobStatus.mockRejectedValue(new AppError('offline', 'No internet. Your details are kept — tap Retry.'));
  await renderScreen(<CompleteJob />);
  await fireEvent.changeText(await screen.findByLabelText('Notes'), '4 m pipe, 1 core cut');
  await fireEvent.press(screen.getByTestId('submit-work'));
  expect(await screen.findByText(/No internet/)).toBeTruthy();
  expect(screen.getByText('Retry')).toBeTruthy();
  expect(screen.getByDisplayValue('4 m pipe, 1 core cut')).toBeTruthy();
  await waitFor(() => expect(J.setJobStatus).toHaveBeenCalledTimes(1));
});

test('additional work (e.g. fridge repair) is saved with the work done', async () => {
  J.getMyJob.mockResolvedValue(job());
  J.setJobStatus.mockResolvedValue(job({ status: 'completed' }));
  await renderScreen(<CompleteJob />);
  await fireEvent.press(await screen.findByText('General service'));
  await fireEvent.press(screen.getByText('Add additional work'));
  await fireEvent.press(await screen.findByText('Fridge'));
  await fireEvent.changeText(screen.getByLabelText('What was done'), 'Gas charging');
  await fireEvent.press(screen.getByTestId('submit-work'));
  await waitFor(() => expect(J.setJobStatus).toHaveBeenCalled());
  expect(J.setJobStatus.mock.calls[0][2]?.workDone).toEqual(['General service', 'Additional: Fridge – Gas charging']);
});
