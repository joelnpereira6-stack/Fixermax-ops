import { loadDraft, saveDraft, clearDraft } from '../draftStore';

const mem = new Map<string, string>();
const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) };

test('a draft survives until it is cleared', () => {
  saveDraft(store, 'complete:job1', { notes: '4 m pipe', photos: [{ uri: 'file:///a.jpg', uploaded: false }] });
  expect(loadDraft(store, 'complete:job1', null)).toEqual({ notes: '4 m pipe', photos: [{ uri: 'file:///a.jpg', uploaded: false }] });
  clearDraft(store, 'complete:job1');
  expect(loadDraft(store, 'complete:job1', 'empty')).toBe('empty');
});
test('a broken saved draft falls back to the default', () => {
  mem.set('fx-draft:bad', '{not json');
  expect(loadDraft(store, 'bad', 1)).toBe(1);
});
