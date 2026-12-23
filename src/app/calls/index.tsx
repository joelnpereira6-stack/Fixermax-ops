import { RefreshControl } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Screen } from '@/ui/Screen';
import { T } from '@/ui/Text';
import { LeadsBoard } from '@/features/leads/LeadsBoard';

export default function Calls() {
  const qc = useQueryClient();
  return (
    <Screen refreshControl={<RefreshControl refreshing={false} onRefresh={() => { qc.invalidateQueries({ queryKey: ['leads'] }); }} />}>
      <T v="display" accessibilityRole="header">Leads</T>
      <LeadsBoard detailHref={(id) => `/calls/lead/${id}`} />
    </Screen>
  );
}
