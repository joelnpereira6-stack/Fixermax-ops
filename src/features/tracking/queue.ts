import type { PointIn } from '@/api/points';

type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
const KEY = 'fx.route.queue';
const MAX = 2000;

/** Route points waiting to be sent. Saved on the phone so nothing is lost without signal or if the app closes. */
export class PointQueue {
  private busy: Promise<void> | null = null;
  constructor(private store: KV, private send: (p: PointIn[]) => Promise<unknown>) {}

  private read(): PointIn[] {
    try { return JSON.parse(this.store.getItem(KEY) ?? '[]') as PointIn[]; } catch { return []; }
  }
  private write(p: PointIn[]) {
    if (p.length) this.store.setItem(KEY, JSON.stringify(p.slice(-MAX))); else this.store.removeItem(KEY);
  }
  size() { return this.read().length; }
  add(points: PointIn[]) { this.write([...this.read(), ...points]); }

  flush(): Promise<void> {
    if (this.busy) return this.busy;
    this.busy = (async () => {
      const batch = this.read().slice(0, 500);
      if (!batch.length) return;
      try {
        await this.send(batch);
        const rest = this.read().slice(batch.length);
        this.write(rest);
      } catch { /* keep them for next time */ }
    })().finally(() => { this.busy = null; });
    return this.busy;
  }
}
