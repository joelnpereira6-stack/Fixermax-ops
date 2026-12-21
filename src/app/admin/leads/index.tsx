import { useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { listLeads } from '@/api/leads';
import { listStaff } from '@/api/users';
import { toAppError } from '@/api/errors';
import { groupLeads } from '@/domain/parseLeads';
import { can } from '@/domain/roles';
import { istDate } from '@/lib/dates';
import { useMe } from '@/session/SessionProvider';
import { Screen } from '@/ui/Screen';
import { T } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/Segmented';
import { Empty, ErrorBox, Skeleton } from '@/ui/States';
import { LeadCard } from '@/features/leads/LeadCard';
import { useLive } from '@/features/admin/useLive';
import { NoAccess } from '@/features/NoAccess';
import { StatCard } from '@/features/admin/StatCard';

type Tab = 'today' | 'overdue' | 'upcoming' | 'done';

export default function AdminLeads() {
  const me = useMe();
  const ok = can(me, 'view', 'leads');
  const [tab, setTab] = useState<Tab>('today');
  const q = useQuery({ queryKey: ['leads', 'all-admin'], queryFn: () => listLeads(), enabled: ok });
  const callers = useQuery({ queryKey: ['staff', 'telecaller'], queryFn: () => listStaff('telecaller'), enabled: ok });
  useLive(['leads'], [['leads']]);
  if (!ok) return <NoAccess />;
  const g = groupLeads(q.data ?? [], istDate());
  const name = (id: string | null) => callers.data?.find((c) => c.id === id)?.full_name ?? 'Not assigned';
  const calledToday = (q.data ?? []).filter((l) => l.last_called_at && istDate(new Date(l.last_called_at)) === istDate()).length;
  const converted = (q.data ?? []).filter((l) => l.status === 'converted').length;
  return (
    <Screen contentStyle={{ maxWidth: 1000 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T v="display" accessibilityRole="header">Leads</T>
        {can(me, 'edit', 'leads') ? <Button title="Add leads" icon="plus" size="md" onPress={() => router.push('/admin/leads/import')} /> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        <StatCard label="To call today" value={String(g.today.length + g.overdue.length)} sub={`${g.overdue.length} overdue`} />
        <StatCard label="Called today" value={String(calledToday)} />
        <StatCard accent label="Converted" value={String(converted)} />
      </View>
      <Segmented value={tab} onChange={setTab} options={[
        { key: 'today', label: `Today · ${g.today.length}` }, { key: 'overdue', label: `Overdue · ${g.overdue.length}` },
        { key: 'upcoming', label: `Upcoming · ${g.upcoming.length}` }, { key: 'done', label: `Done · ${g.done.length}` },
      ]} />
      {q.isLoading ? <Skeleton h={200} /> : q.error ? <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} /> : !g[tab].length ? (
        <Empty icon="list" title="No leads here" />
      ) : (
        <View style={{ gap: 10 }}>{g[tab].map((l) => <LeadCard key={l.id} lead={l} assignee={name(l.telecaller_id)} onPress={() => router.push(`/admin/leads/${l.id}`)} />)}</View>
      )}
    </Screen>
  );
}
