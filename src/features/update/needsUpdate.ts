export function needsUpdate(current: string | null | undefined, latest: { version_code: number } | null | undefined): boolean {
  const c = Number(current);
  if (!latest || !current || !Number.isFinite(c) || c <= 0) return false;
  return latest.version_code > c;
}
