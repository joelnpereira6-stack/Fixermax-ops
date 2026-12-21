jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  reverseGeocodeAsync: jest.fn(async () => []),
  Accuracy: { High: 4 },
}));
import * as Location from 'expo-location';
import { getFix, LocationError } from '../location';

const L = Location as jest.Mocked<typeof Location>;

test('denied permission is refused and nothing is returned', async () => {
  L.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'denied', granted: false } as never);
  await expect(getFix()).rejects.toEqual(new LocationError('denied'));
  expect(L.getCurrentPositionAsync).not.toHaveBeenCalled();
});

test('no fix within the time limit is a timeout, not a fake location', async () => {
  jest.useFakeTimers();
  L.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted', granted: true } as never);
  L.getCurrentPositionAsync.mockReturnValue(new Promise(() => undefined));
  const p = getFix(15000);
  const check = expect(p).rejects.toEqual(new LocationError('timeout'));
  await jest.advanceTimersByTimeAsync(15001);
  await check;
  jest.useRealTimers();
});

test('a good fix returns rounded coordinates', async () => {
  L.requestForegroundPermissionsAsync.mockResolvedValue({ status: 'granted', granted: true } as never);
  L.getCurrentPositionAsync.mockResolvedValue({ coords: { latitude: 8.5581234, longitude: 76.8812345, accuracy: 12 } } as never);
  await expect(getFix()).resolves.toEqual({ lat: 8.558123, lng: 76.881235, accuracy: 12 });
});
