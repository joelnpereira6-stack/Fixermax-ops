export type Pt = { lat: number; lng: number; at: string; accuracy?: number | null };

/** Straight-line distance in metres (haversine). */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const MAX_ACCURACY_M = 200;
const MIN_MOVE_M = 40;
const REPEAT_AFTER_MS = 10 * 60000;

/** Removes noisy fixes and points that add nothing (same place, a few minutes later). Always keeps the last point. */
export function thinPoints<T extends Pt>(pts: T[]): T[] {
  const good = pts.filter((x) => x.accuracy == null || x.accuracy <= MAX_ACCURACY_M);
  const out: T[] = [];
  for (const x of good) {
    const last = out[out.length - 1];
    if (!last || distanceM(last, x) >= MIN_MOVE_M || +new Date(x.at) - +new Date(last.at) >= REPEAT_AFTER_MS) out.push(x);
  }
  const tail = good[good.length - 1];
  if (tail && out[out.length - 1] !== tail) out.push(tail);
  return out;
}

export type Stop = { lat: number; lng: number; from: string; to: string; minutes: number };

/** Total distance travelled and places where the person stayed (within 100 m) for 10 minutes or more. */
export function routeStats(pts: Pt[]): { distanceM: number; stops: Stop[] } {
  let dist = 0;
  const stops: Stop[] = [];
  let i = 0;
  for (let k = 1; k < pts.length; k++) dist += distanceM(pts[k - 1], pts[k]);
  while (i < pts.length) {
    let j = i;
    while (j + 1 < pts.length && distanceM(pts[i], pts[j + 1]) <= 100) j++;
    const minutes = Math.round((+new Date(pts[j].at) - +new Date(pts[i].at)) / 60000);
    if (j > i && minutes >= 10) stops.push({ lat: pts[i].lat, lng: pts[i].lng, from: pts[i].at, to: pts[j].at, minutes });
    i = j + 1;
  }
  return { distanceM: dist, stops };
}
