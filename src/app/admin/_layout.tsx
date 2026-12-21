import { RoleGate } from '@/session/RoleGate';
import { useSession } from '@/session/SessionProvider';
import { AppShell } from '@/ui/AppShell';
import { adminNav, adminPhoneNav } from '@/features/adminNav';

export default function AdminLayout() {
  const { profile, signOut } = useSession();
  const items = profile ? adminNav(profile) : [];
  return (
    <RoleGate roles={['main_admin', 'manager']}>
      {profile ? <AppShell items={items} phoneItems={adminPhoneNav(items)} me={profile} onSignOut={signOut}
        hideBar={(p) => /^\/admin\/(jobs|users|leads|staff|customers)\/[^/]+/.test(p)} /> : null}
    </RoleGate>
  );
}
