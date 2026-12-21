// Web: the browser's own localStorage keeps people signed in.
export const authStorage: Storage | undefined = typeof window !== 'undefined' ? window.localStorage : undefined;
