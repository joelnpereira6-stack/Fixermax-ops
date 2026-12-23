import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { getDocument } from '@/api/documents';
import { can } from '@/domain/roles';
import { useMe } from '@/session/SessionProvider';
import { BillBuilder } from '@/features/billing/BillBuilder';
import { NoAccess } from '@/features/NoAccess';
import { Screen } from '@/ui/Screen';
import { Skeleton } from '@/ui/States';

export default function EditBill() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const q = useQuery({ queryKey: ['docs', id], queryFn: () => getDocument(id) });
  if (!q.data) return <Screen back title="Edit bill"><Skeleton h={300} /></Screen>;
  if (!can(me, 'edit', q.data.kind === 'invoice' ? 'bills' : 'quotations')) return <NoAccess />;
  return <BillBuilder kind={q.data.kind} editId={id} />;
}
