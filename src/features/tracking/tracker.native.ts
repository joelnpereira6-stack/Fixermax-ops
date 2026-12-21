// Route tracking between check-in and check-out. No notification is shown, so when the app is
// closed Android decides how often to deliver locations (usually a few times an hour). While the
// app is open we also take a point every few minutes, and every action (check-in, job steps,
// expenses, check-out) adds an exact point.
import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { sendPoints, type PointIn } from '@/api/points';
import { authStorage } from '@/api/authStorage';
import { PointQueue } from './queue';
import { thinPoints } from './route';

const TASK = 'fixermax-route';
const mem = new Map<string, string>();
const store = authStorage ?? { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); }, removeItem: (k: string) => { mem.delete(k); } };
export const queue = new PointQueue(store, sendPoints);

const toPoint = (l: Location.LocationObject, source = 'track'): PointIn => ({
  lat: l.coords.latitude, lng: l.coords.longitude, accuracy: l.coords.accuracy ?? null, at: new Date(l.timestamp).toISOString(), source,
});

TaskManager.defineTask<{ locations: Location.LocationObject[] }>(TASK, async ({ data, error }) => {
  if (error || !data?.locations?.length) return;
  queue.add(thinPoints(data.locations.map((l) => toPoint(l))));
  await queue.flush();
});

let watcher: Location.LocationSubscription | null = null;

/** Starts tracking. Asks for "Allow all the time" if not given yet; works with "While using the app" too. */
export async function startTracking(): Promise<{ background: boolean }> {
  const fg = await Location.getForegroundPermissionsAsync();
  if (!fg.granted) return { background: false };
  let bg = (await Location.getBackgroundPermissionsAsync()).granted;
  if (!bg) {
    try { bg = (await Location.requestBackgroundPermissionsAsync()).granted; } catch { bg = false; }
  }
  if (bg && !(await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false))) {
    await Location.startLocationUpdatesAsync(TASK, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 5 * 60000,
      distanceInterval: 100,
      deferredUpdatesInterval: 5 * 60000,
    }).catch(() => undefined);
  }
  await watchWhileOpen();
  return { background: bg };
}

/** Points every few minutes while the app is on screen. */
export async function watchWhileOpen() {
  if (watcher) return;
  const fg = await Location.getForegroundPermissionsAsync();
  if (!fg.granted) return;
  watcher = await Location.watchPositionAsync(
    { accuracy: Location.Accuracy.Balanced, timeInterval: 3 * 60000, distanceInterval: 80 },
    (l) => { queue.add([toPoint(l)]); void queue.flush(); },
  ).catch(() => null);
}

export async function stopTracking() {
  watcher?.remove();
  watcher = null;
  if (await Location.hasStartedLocationUpdatesAsync(TASK).catch(() => false)) await Location.stopLocationUpdatesAsync(TASK).catch(() => undefined);
  await queue.flush();
}

/** An exact point for an action (check-in, reached site, expense...). */
export function markPoint(lat: number, lng: number, source: string, accuracy: number | null = null) {
  queue.add([{ lat, lng, accuracy, at: new Date().toISOString(), source }]);
  void queue.flush();
}

export const flushPoints = () => queue.flush();
