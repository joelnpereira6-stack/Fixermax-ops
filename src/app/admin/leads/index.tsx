import { RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { can } from '@/domain/roles';
import { useToday } from '@/lib/useToday';
import { istDate } from '@/lib/dates';
import { useMe } from '@/session/SessionProvider';
import { Screen } from '@/ui/Screen';
import { T } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { LeadsBoard } from '@/features/leads/LeadsBoard';
import { NoAccess } from '@/features/NoAccess';
import { StatCard } from '@/features/admin/StatCard';

export default function AdminLeads() {
  const me = useMe();
  const qc = useQueryClient();
  const today = useToday();
  if (!can(me, 'view', 'leads')) return <NoAccess />;
  return (
    <Screen contentStyle={{ maxWidth: 1000 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => { qc.invalidateQueries({ queryKey: ['leads'] }); }} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T v="display" accessibilityRole="header">Leads</T>
        {can(me, 'edit', 'leads') ? <Button title="Add leads" icon="plus" size="md" onPress={() => router.push('/admin/leads/import')} /> : null}
      </View>
      <LeadsBoard detailHref={(id) => `/admin/leads/${id}`} header={(all) => {
        const notCalled = all.filter((l) => !l.last_called_at && (l.status === 'new' || l.status === 'follow_up')).length;
        const calledToday = all.filter((l) => l.last_called_at && istDate(new Date(l.last_called_at)) === today).length;
        const confirmed = all.filter((l) => l.status === 'converted').length;
        return (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            <StatCard label="Not called yet" value={String(notCalled)} />
            <StatCard label="Called today" value={String(calledToday)} />
            <StatCard accent label="Confirmed" value={String(confirmed)} />
          </View>
        );
      }} />
    </Screen>
  );
}
