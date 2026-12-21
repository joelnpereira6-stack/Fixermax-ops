// Web: no background tracking. Actions still record an exact point.
import { sendPoints } from '@/api/points';

export async function startTracking(): Promise<{ background: boolean }> { return { background: false }; }
export async function watchWhileOpen() {}
export async function stopTracking() {}
export function markPoint(lat: number, lng: number, source: string, accuracy: number | null = null) {
  void sendPoints([{ lat, lng, accuracy, at: new Date().toISOString(), source }]).catch(() => undefined);
}
export const flushPoints = async () => {};
