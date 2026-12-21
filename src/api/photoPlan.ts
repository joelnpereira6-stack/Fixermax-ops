export const MAX_EDGE = 1600;
export const JPEG_QUALITY = 0.6;

export function compressPlan(size: { width: number; height: number }): { width: number } | { height: number } | null {
  if (Math.max(size.width, size.height) <= MAX_EDGE) return null;
  return size.width >= size.height ? { width: MAX_EDGE } : { height: MAX_EDGE };
}

export function photoPath(at: Date, id: string): string {
  return `${at.getUTCFullYear()}/${String(at.getUTCMonth() + 1).padStart(2, '0')}/${id}.jpg`;
}
