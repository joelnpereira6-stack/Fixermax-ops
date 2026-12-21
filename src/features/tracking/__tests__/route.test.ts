import { distanceM, thinPoints, routeStats } from '../route';

const p = (lat: number, lng: number, min: number, accuracy: number | null = 10) =>
  ({ lat, lng, at: new Date(Date.UTC(2026, 11, 22, 4, min)).toISOString(), accuracy });

test('distance between two points in metres', () => {
  expect(Math.round(distanceM({ lat: 8.5, lng: 76.9 }, { lat: 8.5, lng: 76.9 }))).toBe(0);
  const d = distanceM({ lat: 8.5, lng: 76.9 }, { lat: 8.51, lng: 76.9 });
  expect(d).toBeGreaterThan(1100);
  expect(d).toBeLessThan(1120);
});
test('drops very inaccurate fixes and near-duplicates, keeps the first and last', () => {
  const pts = [p(8.5, 76.9, 0), p(8.50001, 76.9, 1), p(8.5, 76.9, 2, 900), p(8.51, 76.9, 5), p(8.51001, 76.9, 30)];
  const out = thinPoints(pts);
  expect(out.map((x) => x.at)).toEqual([pts[0].at, pts[3].at, pts[4].at]);
});
test('keeps a stationary point again after 10 minutes, so stops show up', () => {
  const pts = [p(8.5, 76.9, 0), p(8.5, 76.9, 4), p(8.5, 76.9, 12)];
  expect(thinPoints(pts).length).toBe(2);
});
test('route stats: total distance and stops longer than 10 minutes', () => {
  const pts = [p(8.5, 76.9, 0), p(8.51, 76.9, 10), p(8.51001, 76.9, 25), p(8.51002, 76.9, 40), p(8.52, 76.9, 50)];
  const s = routeStats(pts);
  expect(Math.round(s.distanceM / 100)).toBe(22);
  expect(s.stops.length).toBe(1);
  expect(s.stops[0].minutes).toBe(30);
});
test('empty route', () => {
  expect(routeStats([])).toEqual({ distanceM: 0, stops: [] });
  expect(thinPoints([])).toEqual([]);
});
