import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { fakeMe, renderScreen } from '@/test/render';
import * as Offers from '@/api/offers';
import * as WA from '@/lib/openWhatsApp';
import { authStorage } from '@/api/authStorage';
import { SendOffer } from '../SendOffer';
import { WhatsAppSheet } from '../WhatsAppSheet';
import type { Lead } from '@/api/types';

const lead = (id: string, name: string, phone: string, x: object = {}) => ({ id, name, phone, area: 'Trivandrum', status: 'closed', follow_up_on: null, received_at: '2026-12-20T00:00:00Z', ...x });
const mockLeads = [lead('a', 'Anil', '9847012345'), lead('b', 'Unknown', '9847012346', { area: 'Kollam' }), lead('c', 'Meera', '9847012347'), lead('d', 'Opted', '9847012348', { no_marketing: true })];
let mockRole = 'main_admin';
jest.mock('@/session/SessionProvider', () => ({ useMe: () => ({ ...fakeMeRef(), role: mockRole }) }));
const fakeMeRef = () => fakeMe;
jest.mock('@/api/leads', () => ({ listLeads: jest.fn(async () => mockLeads) }));
jest.mock('@/api/offers', () => ({
  listOffers: jest.fn(async () => [{ id: 'o1', title: 'New Year', message: 'Hi {name}, 20% off', poster_path: '2026/12/p.jpg' }]),
  posterUrls: jest.fn(async () => ({ '2026/12/p.jpg': 'https://x/p.jpg' })),
  offerPhones: jest.fn(async () => []), leadOffers: jest.fn(async () => []),
  markOfferSent: jest.fn(async () => ({ already: false })), unmarkOfferSent: jest.fn(async () => null), setNoMarketing: jest.fn(async () => null),
}));
jest.mock('@/lib/openWhatsApp', () => ({
  whatsAppApps: jest.fn(() => ['com.whatsapp']), openWhatsAppChat: jest.fn(async () => 'whatsapp'), posterFile: jest.fn(async () => 'file:///p.jpg'),
}));
const O = jest.mocked(Offers);
const W = jest.mocked(WA);
beforeEach(() => { jest.clearAllMocks(); mockRole = 'main_admin'; authStorage?.clear(); W.whatsAppApps.mockReturnValue(['com.whatsapp']); });

async function start() {
  await renderScreen(<SendOffer initialTab="closed" />);
  await fireEvent.press(await screen.findByTestId('pick-o1'));
  await waitFor(() => expect(screen.getByText('Start sending · 3')).toBeTruthy());
}

test('sends one by one with poster and name filled in; records each', async () => {
  await start();
  await fireEvent.press(screen.getByTestId('tick-c'));
  await fireEvent.press(await screen.findByText('Start sending · 2'));
  expect(await screen.findByText('1 of 2')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('run-open'));
  await waitFor(() => expect(W.openWhatsAppChat).toHaveBeenLastCalledWith({ app: 'com.whatsapp', phone: '9847012345', text: 'Hi Anil, 20% off', image: 'file:///p.jpg' }));
  expect(O.markOfferSent).toHaveBeenCalledWith('o1', 'a');
  expect(await screen.findByText('2 of 2')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('run-open'));
  await waitFor(() => expect(W.openWhatsAppChat).toHaveBeenLastCalledWith(expect.objectContaining({ phone: '9847012346', text: 'Hi, 20% off' })));
  expect(await screen.findByText('New Year: opened for 2 of 2 customers.')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('not-sent'));
  await waitFor(() => expect(O.unmarkOfferSent).toHaveBeenCalledWith('o1', 'b'));
  expect(await screen.findByText('New Year: opened for 1 of 2 customers.')).toBeTruthy();
});

test('place filter and people who already got it are left out', async () => {
  O.offerPhones.mockResolvedValueOnce(['9847012347']);
  await renderScreen(<SendOffer initialTab="closed" />);
  await fireEvent.press(await screen.findByTestId('pick-o1'));
  expect(await screen.findByText('Start sending · 2')).toBeTruthy();
  expect(screen.getByText('Left out: 1 already got it, 1 asked not to be messaged')).toBeTruthy();
  await fireEvent.changeText(screen.getByTestId('offer-place'), 'kollam');
  expect(await screen.findByText('Start sending · 1')).toBeTruthy();
});

test('someone else sent it meanwhile: WhatsApp does not open, moves on', async () => {
  await start();
  O.markOfferSent.mockResolvedValueOnce({ already: true });
  await fireEvent.press(screen.getByTestId('offer-start'));
  await fireEvent.press(await screen.findByTestId('run-open'));
  expect(await screen.findByText('2 of 3')).toBeTruthy();
  expect(W.openWhatsAppChat).not.toHaveBeenCalled();
});

test('WhatsApp fails to open: the record is undone and the customer stays next', async () => {
  await start();
  W.openWhatsAppChat.mockRejectedValueOnce(new Error('no activity'));
  await fireEvent.press(screen.getByTestId('offer-start'));
  await fireEvent.press(await screen.findByTestId('run-open'));
  await waitFor(() => expect(O.unmarkOfferSent).toHaveBeenCalledWith('o1', 'a'));
  expect(screen.getByText('1 of 3')).toBeTruthy();
});

test('two WhatsApp apps: asks once and remembers', async () => {
  W.whatsAppApps.mockReturnValue(['com.whatsapp', 'com.whatsapp.w4b']);
  await start();
  await fireEvent.press(screen.getByTestId('offer-start'));
  await fireEvent.press(await screen.findByTestId('run-open'));
  await fireEvent.press(await screen.findByTestId('wa-com.whatsapp.w4b'));
  await waitFor(() => expect(W.openWhatsAppChat).toHaveBeenLastCalledWith(expect.objectContaining({ app: 'com.whatsapp.w4b' })));
  expect(await screen.findByText('2 of 3')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('run-open'));
  await waitFor(() => expect(W.openWhatsAppChat).toHaveBeenCalledTimes(2));
});

test('telecallers use offers but cannot add or edit them', async () => {
  mockRole = 'telecaller';
  await renderScreen(<SendOffer initialTab="closed" />);
  await screen.findByTestId('pick-o1');
  expect(screen.queryByTestId('offer-new')).toBeNull();
  expect(screen.queryByText('Edit')).toBeNull();
});

test('one lead: own message needs no offer and is not recorded as one', async () => {
  const onClose = jest.fn();
  await renderScreen(<WhatsAppSheet lead={mockLeads[0] as unknown as Lead} visible onClose={onClose} />);
  await fireEvent.changeText(screen.getByTestId('wa-text'), 'Technician is on the way');
  await fireEvent.press(screen.getByTestId('wa-send'));
  await waitFor(() => expect(W.openWhatsAppChat).toHaveBeenCalledWith({ app: 'com.whatsapp', phone: '9847012345', text: 'Technician is on the way', image: null }));
  expect(O.markOfferSent).not.toHaveBeenCalled();
  await waitFor(() => expect(onClose).toHaveBeenCalled());
});

test('one lead: saved offer fills poster and message; an opted-out lead gets no offers', async () => {
  await renderScreen(<WhatsAppSheet lead={mockLeads[0] as unknown as Lead} visible onClose={jest.fn()} />);
  await fireEvent.press(await screen.findByTestId('offer-o1'));
  expect(screen.getByTestId('wa-text').props.value).toBe('Hi Anil, 20% off');
  await fireEvent(screen.getByTestId('wa-optout'), 'valueChange', true);
  await waitFor(() => expect(O.setNoMarketing).toHaveBeenCalledWith('a', true));
  expect(screen.queryByTestId('offer-o1')).toBeNull();
  expect(screen.queryByTestId('poster-add')).toBeNull();
});
