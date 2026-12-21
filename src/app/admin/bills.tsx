import { can } from '@/domain/roles';
import { useMe } from '@/session/SessionProvider';
import { DocList } from '@/features/billing/DocList';
import { NoAccess } from '@/features/NoAccess';

export default function AdminBills() {
  const me = useMe();
  if (!can(me, 'view', 'bills')) return <NoAccess />;
  return <DocList kind="invoice" title="Bills" canCreate={can(me, 'edit', 'bills')} />;
}
