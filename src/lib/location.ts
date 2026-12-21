import * as Location from 'expo-location';

export type Fix = { lat: number; lng: number; accuracy: number | null };
export class LocationError extends Error {
  constructor(public code: 'denied' | 'timeout' | 'unavailable') {
    super(code);
    this.name = 'LocationError';
  }
}

export const LOCATION_HELP: Record<LocationError['code'], string> = {
  denied: 'Location is off for Fixermax. Allow location in your phone settings (Apps › Fixermax › Permissions), then try again.',
  timeout: "Couldn't get your location. Step outside or near a window and try again.",
  unavailable: 'Location is not available on this device. Turn on GPS and try again.',
};

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** A fresh GPS fix or an error. Never returns a guessed or stale location. */
export async function getFix(timeoutMs = 15000): Promise<Fix> {
  let perm;
  try {
    perm = await Location.requestForegroundPermissionsAsync();
  } catch {
    throw new LocationError('unavailable');
  }
  if (!perm.granted) throw new LocationError('denied');
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new LocationError('timeout')), timeoutMs);
  });
  try {
    const pos = await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }), timeout]);
    return { lat: round6(pos.coords.latitude), lng: round6(pos.coords.longitude), accuracy: pos.coords.accuracy ?? null };
  } catch (e) {
    if (e instanceof LocationError) throw e;
    throw new LocationError('unavailable');
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/** Best-effort area name for display ("Kazhakuttam, Thiruvananthapuram"). Empty string if unknown. */
export async function placeName(lat: number, lng: number): Promise<string> {
  try {
    const [a] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    if (!a) return '';
    return [a.district || a.subregion || a.name, a.city].filter(Boolean).join(', ');
  } catch {
    return '';
  }
}

export const mapsLink = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
