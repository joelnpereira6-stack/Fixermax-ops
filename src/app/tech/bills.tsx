import { useMe } from '@/session/SessionProvider';
import { DocList } from '@/features/billing/DocList';

export default function TechBills() {
  const me = useMe();
  return <DocList kind="invoice" title="My bills" createdBy={me.id} canCreate />;
}
