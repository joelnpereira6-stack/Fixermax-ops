import { RoleGate } from '@/session/RoleGate';
import { useSession } from '@/session/SessionProvider';
import { AppShell, type NavItem } from '@/ui/AppShell';

const ITEMS: NavItem[] = [
  { href: '/calls', label: 'Leads', icon: 'list' },
  { href: '/calls/bills', label: 'Bills', icon: 'receipt' },
  { href: '/calls/profile', label: 'Profile', icon: 'user' },
];

export default function CallsLayout() {
  const { profile, signOut } = useSession();
  return (
    <RoleGate roles={['telecaller']}>
      {profile ? <AppShell items={ITEMS} me={profile} onSignOut={signOut} hideBar={(p) => /^\/calls\/(lead|customer)\//.test(p)} /> : null}
    </RoleGate>
  );
}
