import { useLocalSearchParams } from 'expo-router';
import { can } from '@/domain/roles';
import { useMe } from '@/session/SessionProvider';
import { BillBuilder } from '@/features/billing/BillBuilder';
import { NoAccess } from '@/features/NoAccess';

export default function NewBill() {
  const { job, kind, lead } = useLocalSearchParams<{ job?: string; kind?: string; lead?: string }>();
  const me = useMe();
  const k = kind === 'quotation' ? 'quotation' : 'invoice';
  const allowed = me.role === 'technician' ? k === 'invoice' : me.role === 'telecaller' || can(me, 'edit', k === 'invoice' ? 'bills' : 'quotations');
  if (!allowed) return <NoAccess />;
  return <BillBuilder kind={k} jobId={job || undefined} leadId={lead || undefined} />;
}
