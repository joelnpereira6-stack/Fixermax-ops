jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);
jest.mock('@/api/authStorage', () => {
  const m = new Map<string, string>();
  return { authStorage: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k), clear: () => m.clear() } };
});
jest.mock('@/api/supabase', () => ({ supabase: {}, isConfigured: true }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true, navigate: jest.fn() },
  useLocalSearchParams: jest.fn(() => ({ id: 'job-1' })),
  usePathname: () => '/tech/today',
  Redirect: () => null,
  Slot: () => null,
}));
