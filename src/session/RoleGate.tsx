import { Redirect } from 'expo-router';
import type { Role } from '@/domain/roles';
import { useSession } from './SessionProvider';
import { routeFor } from './routeFor';

/** Sends anyone who isn't allowed here to their own home. */
export function RoleGate({ roles, children }: { roles: Role[]; children: React.ReactNode }) {
  const { profile } = useSession();
  if (!profile || !profile.active) return <Redirect href="/login" />;
  if (profile.must_change_password) return <Redirect href="/change-password" />;
  if (!roles.includes(profile.role)) return <Redirect href={routeFor(profile)} />;
  return <>{children}</>;
}
