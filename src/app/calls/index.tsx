import { useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { listLeads, markCalled } from '@/api/leads';
import { toAppError } from '@/api/errors';
import type { Lead } from '@/api/types';
import { groupLeads } from '@/domain/parseLeads';
import { istDate } from '@/lib/dates';
import { useMe } from '@/session/SessionProvider';
import { Screen } from '@/ui/Screen';
import { T } from '@/ui/Text';
import { Segmented } from '@/ui/Segmented';
import { Empty, ErrorBox, Skeleton } from '@/ui/States';
import { useToast } from '@/ui/Toast';
import { LeadCard } from '@/features/leads/LeadCard';
import { OutcomeSheet } from '@/features/leads/OutcomeSheet';
import { useLive } from '@/features/admin/useLive';

type Tab = 'new' | 'today' | 'overdue' | 'upcoming' | 'done';

export default function Calls() {
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('new');
  const [calling, setCalling] = useState<Lead | null>(null);
  const q = useQuery({ queryKey: ['leads', 'mine', me.id], queryFn: () => listLeads({ telecallerId: me.id }) });
  useLive(['leads'], [['leads']]);
  const g = groupLeads(q.data ?? [], istDate());
  const list = g[tab];
  return (
    <Screen refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}>
      <T v="display" accessibilityRole="header">Leads</T>
      <Segmented value={tab} onChange={setTab} options={[
        { key: 'new', label: `New · ${g.new.length}` }, { key: 'today', label: `Call back · ${g.today.length}` }, { key: 'overdue', label: `Overdue · ${g.overdue.length}` },
        { key: 'upcoming', label: `Upcoming · ${g.upcoming.length}` }, { key: 'done', label: `Done · ${g.done.length}` },
      ]} />
      {q.isLoading ? <><Skeleton h={76} /><Skeleton h={76} /><Skeleton h={76} /></> : q.error ? <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} /> : !list.length ? (
        <Empty icon="phone" title={tab === 'new' ? 'No new leads' : tab === 'today' ? 'All done for today' : 'Nothing here'} text={tab === 'new' ? 'New leads from Meta ads and the office appear here, newest on top.' : undefined} />
      ) : (
        <View style={{ gap: 10 }}>
          {list.map((l) => <LeadCard key={l.id} lead={l} onPress={() => router.push(`/calls/lead/${l.id}`)} onCall={l.status === 'converted' || l.status === 'closed' ? undefined : () => { markCalled(l.id).catch(() => undefined); setCalling(l); }} />)}
        </View>
      )}
      {calling ? <OutcomeSheet lead={calling} visible onClose={() => setCalling(null)} onSaved={async (o) => { setCalling(null); toast(o.booked ? 'Job booked and sent to the technician' : 'Call saved', 'ok'); await qc.invalidateQueries({ queryKey: ['leads'] }); }} /> : null}
    </Screen>
  );
}
