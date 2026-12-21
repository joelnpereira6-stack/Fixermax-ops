type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void };
const K = (key: string) => `fx-draft:${key}`;

export function loadDraft<T>(s: KV | undefined, key: string, fallback: T): T {
  try {
    const raw = s?.getItem(K(key));
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
export function saveDraft<T>(s: KV | undefined, key: string, value: T): void {
  try { s?.setItem(K(key), JSON.stringify(value)); } catch { /* storage full: keep in memory only */ }
}
export function clearDraft(s: KV | undefined, key: string): void {
  try { s?.removeItem(K(key)); } catch { /* ignore */ }
}
