import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { listLeads, markCalled, staffNames } from '@/api/leads';
import { toAppError } from '@/api/errors';
import type { Lead } from '@/api/types';
import { leadMark, MARK, type LeadMark } from '@/domain/leads';
import { groupLeads } from '@/domain/parseLeads';
import { useToday } from '@/lib/useToday';
import { useMe } from '@/session/SessionProvider';
import { fonts } from '@/theme/tokens';
import { T } from '@/ui/Text';
import { Segmented } from '@/ui/Segmented';
import { Empty, ErrorBox, Skeleton } from '@/ui/States';
import { useToast } from '@/ui/Toast';
import { useLive } from '@/features/admin/useLive';
import { LeadCard } from './LeadCard';
import { OutcomeSheet } from './OutcomeSheet';

type Tab = 'new' | 'today' | 'overdue' | 'upcoming' | 'done';
const MARKS: LeadMark[] = ['not_called', 'called', 'not_picked', 'confirmed', 'not_interested'];

/** All leads, shared by telecallers, the main admin and managers. Anyone here can call, tag and book. */
export function LeadsBoard({ detailHref, header }: { detailHref: (id: string) => string; header?: (all: Lead[]) => React.ReactNode }) {
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const today = useToday();
  const [tab, setTab] = useState<Tab>('new');
  const [only, setOnly] = useState<LeadMark | null>(null);
  const [calling, setCalling] = useState<Lead | null>(null);
  const q = useQuery({ queryKey: ['leads', 'board'], queryFn: () => listLeads() });
  const names = useQuery({ queryKey: ['staff-names'], queryFn: staffNames, staleTime: 10 * 60_000 });
  useLive(['leads'], [['leads']]);
  const all = q.data ?? [];
  const g = groupLeads(all, today);
  const counts = useMemo(() => {
    const c = Object.fromEntries(MARKS.map((m) => [m, 0])) as Record<LeadMark, number>;
    for (const l of g[tab]) c[leadMark(l)]++;
    return c;
  }, [g, tab]);
  const list = only ? g[tab].filter((l) => leadMark(l) === only) : g[tab];
  const who = (id: string | null) => (id === me.id ? 'you' : names.data?.find((n) => n.id === id)?.full_name);

  return (
    <>
      {header?.(all)}
      <Segmented value={tab} onChange={(t) => { setTab(t); setOnly(null); }} options={[
        { key: 'new', label: `New · ${g.new.length}` }, { key: 'today', label: `Call back · ${g.today.length}` }, { key: 'overdue', label: `Overdue · ${g.overdue.length}` },
        { key: 'upcoming', label: `Upcoming · ${g.upcoming.length}` }, { key: 'done', label: `Done · ${g.done.length}` },
      ]} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {MARKS.filter((m) => counts[m] > 0 || only === m).map((m) => {
          const on = only === m;
          const c = MARK[m];
          return (
            <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Show ${c.label}, ${counts[m]}`}
              onPress={() => setOnly(on ? null : m)} testID={`mark-${m}`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 10, borderRadius: 999, backgroundColor: c.bg, borderWidth: 2, borderColor: on ? c.bar : 'transparent' }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.bar }} />
              <T style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: c.fg }}>{c.label} · {counts[m]}</T>
            </Pressable>
          );
        })}
      </View>
      {q.isLoading ? <><Skeleton h={76} /><Skeleton h={76} /><Skeleton h={76} /></> : q.error ? <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} /> : !list.length ? (
        <Empty icon="phone" title={tab === 'new' ? 'No new leads' : tab === 'today' ? 'All done for today' : 'Nothing here'} text={tab === 'new' ? 'New leads from Meta ads and uploads appear here, newest on top.' : undefined} />
      ) : (
        <View style={{ gap: 10 }}>
          {list.map((l) => (
            <LeadCard key={l.id} lead={l} caller={l.last_called_by ? who(l.last_called_by) : undefined}
              onPress={() => router.push(detailHref(l.id))}
              onCall={l.status === 'converted' || l.status === 'closed' ? undefined : () => {
                markCalled(l.id).then(() => qc.invalidateQueries({ queryKey: ['leads'] })).catch(() => undefined);
                setCalling(l);
              }} />
          ))}
        </View>
      )}
      {calling ? (
        <OutcomeSheet lead={calling} visible onClose={() => setCalling(null)} onSaved={async (o) => {
          const id = calling.id;
          setCalling(null);
          toast(o.booked ? 'Job booked and sent to the technician' : 'Call saved', 'ok');
          await qc.invalidateQueries({ queryKey: ['leads'] });
          if (o.bill) router.push(`/bill/new?lead=${id}`);
        }} />
      ) : null}
    </>
  );
}
