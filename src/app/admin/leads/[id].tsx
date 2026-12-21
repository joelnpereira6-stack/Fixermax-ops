import { useLocalSearchParams } from 'expo-router';
import { can } from '@/domain/roles';
import { useMe } from '@/session/SessionProvider';
import { LeadDetail } from '@/features/leads/LeadDetail';
import { NoAccess } from '@/features/NoAccess';

export default function AdminLead() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  if (!can(me, 'view', 'leads')) return <NoAccess />;
  return <LeadDetail id={id} canConvert={can(me, 'edit', 'jobs')} />;
}
