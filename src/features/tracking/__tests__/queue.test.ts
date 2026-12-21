import { PointQueue } from '../queue';

function memStore() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } };
}
const pt = (min: number, lat = 8.5 + min / 100) => ({ lat, lng: 76.9, at: new Date(Date.UTC(2026, 11, 22, 4, min)).toISOString(), accuracy: 10 });

test('queued points are sent and cleared', async () => {
  const send = jest.fn().mockResolvedValue(2);
  const q = new PointQueue(memStore(), send);
  q.add([pt(0), pt(5)]);
  await q.flush();
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][0]).toHaveLength(2);
  expect(q.size()).toBe(0);
});
test('points stay queued when sending fails (no signal), and go next time', async () => {
  const send = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(1);
  const store = memStore();
  const q = new PointQueue(store, send);
  q.add([pt(0)]);
  await q.flush();
  expect(q.size()).toBe(1);
  const q2 = new PointQueue(store, send);
  expect(q2.size()).toBe(1);
  await q2.flush();
  expect(q2.size()).toBe(0);
});
test('queue never grows past 2000 points (keeps the newest)', () => {
  const q = new PointQueue(memStore(), jest.fn());
  q.add(Array.from({ length: 2100 }, (_, i) => pt(i % 60, 8 + i / 1000)));
  expect(q.size()).toBe(2000);
});
test('two flushes at once send once', async () => {
  let resolve!: (n: number) => void;
  const send = jest.fn(() => new Promise<number>((r) => { resolve = r; }));
  const q = new PointQueue(memStore(), send);
  q.add([pt(0)]);
  const a = q.flush(); const b = q.flush();
  resolve(1); await Promise.all([a, b]);
  expect(send).toHaveBeenCalledTimes(1);
});
