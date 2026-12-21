import { RoleGate } from '@/session/RoleGate';
import { useSession } from '@/session/SessionProvider';
import { AppShell, type NavItem } from '@/ui/AppShell';

const ITEMS: NavItem[] = [
  { href: '/tech/today', label: 'Today', icon: 'home' },
  { href: '/tech/jobs', label: 'Jobs', icon: 'brief' },
  { href: '/tech/bills', label: 'Bills', icon: 'receipt' },
  { href: '/tech/profile', label: 'Profile', icon: 'user' },
];

export default function TechLayout() {
  const { profile, signOut } = useSession();
  return (
    <RoleGate roles={['technician']}>
      {profile ? <AppShell items={ITEMS} me={profile} onSignOut={signOut} hideBar={(p) => /^\/tech\/jobs\/[^/]+/.test(p)} /> : null}
    </RoleGate>
  );
}
