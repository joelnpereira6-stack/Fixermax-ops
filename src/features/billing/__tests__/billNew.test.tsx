import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderScreen } from '@/test/render';

jest.mock('@/session/SessionProvider', () => ({ useMe: () => require('@/test/render').fakeMe, useSession: () => ({ onError: jest.fn(), profile: require('@/test/render').fakeMe }) }));
jest.mock('@/api/rates', () => ({ listRates: jest.fn(async () => [{ id: 'r1', name: 'AC installation charge', unit: 'Per AC', rate_paise: 200000, active: true, sort: 1 }]) }));
jest.mock('@/api/jobs', () => ({ getJob: jest.fn() }));
jest.mock('@/api/documents', () => ({ saveDocument: jest.fn() }));
jest.mock('@/pdf/exportPdf', () => ({ exportPdf: jest.fn(async () => undefined) }));
import * as docs from '@/api/documents';
import { BillBuilder } from '../BillBuilder';

const D = docs as jest.Mocked<typeof docs>;
beforeEach(() => { jest.clearAllMocks(); require('@/api/authStorage').authStorage.clear(); });

test('adding an item from the rate list and raising qty updates the total', async () => {
  await renderScreen(<BillBuilder kind="invoice" />);
  await fireEvent.changeText(await screen.findByLabelText('Customer name'), 'Omega');
  await fireEvent.press(screen.getByText('Add from rate list'));
  await fireEvent.press(await screen.findByText('AC installation charge'));
  expect((await screen.findAllByText('₹ 2,000')).length).toBeGreaterThan(0);
  await fireEvent.press(screen.getByLabelText('More AC installation charge'));
  expect(await screen.findByTestId('bill-total')).toHaveTextContent('₹ 4,000');
});

test('the price of a line can be changed on the bill (rate list unchanged)', async () => {
  await renderScreen(<BillBuilder kind="invoice" />);
  await fireEvent.press(await screen.findByText('Add from rate list'));
  await fireEvent.press(await screen.findByText('AC installation charge'));
  await fireEvent.press(await screen.findByTestId('edit-line-0'));
  await fireEvent.changeText(screen.getByTestId('line-rate'), '1750');
  await fireEvent.press(screen.getByTestId('save-line'));
  expect(await screen.findByTestId('bill-total')).toHaveTextContent('₹ 1,750');
  await fireEvent.press(screen.getByLabelText('More AC installation charge'));
  expect(await screen.findByTestId('bill-total')).toHaveTextContent('₹ 3,500');
});

test('tapping save twice creates one bill', async () => {
  let finish!: (v: unknown) => void;
  D.saveDocument.mockImplementation(() => new Promise((r) => { finish = r; }) as never);
  await renderScreen(<BillBuilder kind="invoice" />);
  await fireEvent.changeText(await screen.findByLabelText('Customer name'), 'Omega');
  await fireEvent.press(screen.getByText('Add from rate list'));
  await fireEvent.press(await screen.findByText('AC installation charge'));
  const save = screen.getByTestId('save-bill');
  const a = fireEvent.press(save);
  const b = fireEvent.press(save);
  await waitFor(() => expect(D.saveDocument).toHaveBeenCalledTimes(1));
  finish({ id: 'd1', number: 'FXM-0001', kind: 'invoice', customer_name: 'Omega', lines: [], doc_date: '2026-12-22', discount_paise: 0, gst_percent: null });
  await Promise.all([a, b]);
  expect(D.saveDocument).toHaveBeenCalledTimes(1);
  await screen.unmount();
});
