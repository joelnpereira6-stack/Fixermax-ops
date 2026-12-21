import { useCallback, useState } from 'react';
import { authStorage } from '@/api/authStorage';
import { clearDraft, loadDraft, saveDraft } from './draftStore';

/** Form state that survives app restarts and failed saves, until clear() after a successful save. */
export function useDraft<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => loadDraft(authStorage, key, initial));
  const set = useCallback((next: T | ((v: T) => T)) => {
    setValue((prev) => {
      const v = typeof next === 'function' ? (next as (v: T) => T)(prev) : next;
      saveDraft(authStorage, key, v);
      return v;
    });
  }, [key]);
  const clear = useCallback(() => { clearDraft(authStorage, key); setValue(initial); }, [key, initial]);
  return [value, set, clear] as const;
}
