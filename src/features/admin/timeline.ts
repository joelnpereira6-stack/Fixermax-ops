import type { JobEvent } from '@/api/types';
import { mapsLink } from '@/lib/location';

const LABEL: Record<string, string> = { accepted: 'Accepted', reached_site: 'Reached site', completed: 'Work completed', billed: 'Bill made', cancelled: 'Cancelled' };

export function timeline(createdAt: string, events: JobEvent[]) {
  return [
    { key: 'created', label: 'Job created', at: createdAt, map: null as string | null, note: null as string | null },
    ...[...events].sort((a, b) => a.at.localeCompare(b.at)).map((e) => ({
      key: e.id, label: LABEL[e.status] ?? e.status, at: e.at, note: e.note,
      map: e.lat != null && e.lng != null ? mapsLink(e.lat, e.lng) : null,
    })),
  ];
}
