import { can } from '@/domain/roles';
import { useMe } from '@/session/SessionProvider';
import { DocList } from '@/features/billing/DocList';
import { NoAccess } from '@/features/NoAccess';

export default function AdminQuotes() {
  const me = useMe();
  if (!can(me, 'view', 'quotations')) return <NoAccess />;
  return <DocList kind="quotation" title="Quotations" canCreate={can(me, 'edit', 'quotations')} />;
}
