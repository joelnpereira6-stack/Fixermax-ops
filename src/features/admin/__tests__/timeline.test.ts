import { timeline } from '../timeline';

test('timeline lists events in time order with map links', () => {
  const t = timeline('2026-12-22T03:00:00Z', [
    { id: 'b', job_id: 'j', status: 'reached_site', by_user: 'u', at: '2026-12-22T05:00:00Z', lat: 8.5, lng: 76.9, note: null },
    { id: 'a', job_id: 'j', status: 'accepted', by_user: 'u', at: '2026-12-22T04:00:00Z', lat: null, lng: null, note: null },
  ]);
  expect(t.map((x) => x.label)).toEqual(['Job created', 'Accepted', 'Reached site']);
  expect(t[2].map).toBe('https://www.google.com/maps/search/?api=1&query=8.5,76.9');
  expect(t[1].map).toBeNull();
});
