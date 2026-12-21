import { useLocalSearchParams } from 'expo-router';
import { LeadDetail } from '@/features/leads/LeadDetail';

export default function CallLead() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <LeadDetail id={id} canConvert={false} />;
}
