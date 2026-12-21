import type { Profile } from '@/api/types';

export type Home = '/tech/today' | '/calls' | '/admin' | '/change-password' | '/login';

export function routeFor(p: Pick<Profile, 'role' | 'must_change_password' | 'active'> | null): Home {
  if (!p || !p.active) return '/login';
  if (p.must_change_password) return '/change-password';
  switch (p.role) {
    case 'technician': return '/tech/today';
    case 'telecaller': return '/calls';
    default: return '/admin';
  }
}
