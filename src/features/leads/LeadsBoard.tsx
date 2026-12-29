import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { listLeads, markCalled, staffNames } from '@/api/leads';
import { toAppError } from '@/api/errors';
import type { Lead } from '@/api/types';
import { leadMark, MARK, type LeadMark } from '@/domain/leads';
import { groupLeads, searchLeads } from '@/domain/parseLeads';
import { useToday } from '@/lib/useToday';
import { useMe } from '@/session/SessionProvider';
import { colors, fonts } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { Empty, ErrorBox, Skeleton } from '@/ui/States';
import { useToast } from '@/ui/Toast';
import { useLive } from '@/features/admin/useLive';
import { AddLeadSheet } from './AddLeadSheet';
import { LeadCard } from './LeadCard';
import { OutcomeSheet } from './OutcomeSheet';
import { WhatsAppSheet } from '@/features/offers/WhatsAppSheet';

type Tab = 'new' | 'today' | 'overdue' | 'upcoming' | 'confirmed' | 'closed';
const TABS: { key: Tab; label: string; sub: string; color: string; bg: string }[] = [
  { key: 'new', label: 'New', sub: 'Not called yet', color: '#7A5A00', bg: '#FFF4CC' },
  { key: 'today', label: 'Call back', sub: 'Today', color: '#1F4FD8', bg: '#E8EEFF' },
  { key: 'overdue', label: 'Overdue', sub: 'Missed call-backs', color: '#B42318', bg: '#FDE8E6' },
  { key: 'upcoming', label: 'Upcoming', sub: 'Later dates', color: '#3D3D3A', bg: '#EDEDEA' },
  { key: 'confirmed', label: 'Confirmed', sub: 'Job booked', color: '#127A3A', bg: '#E3F6EA' },
  { key: 'closed', label: 'Not interested', sub: 'Closed', color: '#5C5C58', bg: '#EDEDEA' },
];
const MARKS: LeadMark[] = ['not_called', 'called', 'not_picked', 'confirmed', 'not_interested'];

/** All leads, shared by telecallers, the main admin and managers. Big tabs, search, colour filter, add a lead by hand. */
export function LeadsBoard({ detailHref, header }: { detailHref: (id: string) => string; header?: (all: Lead[]) => React.ReactNode }) {
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const today = useToday();
  const [tab, setTab] = useState<Tab>('new');
  const [q, setQ] = useState('');
  const [only, setOnly] = useState<LeadMark | null>(null);
  const [calling, setCalling] = useState<Lead | null>(null);
  const [chat, setChat] = useState<Lead | null>(null);
  const [adding, setAdding] = useState(false);
  const leads = useQuery({ queryKey: ['leads', 'board'], queryFn: () => listLeads() });
  const names = useQuery({ queryKey: ['staff-names'], queryFn: staffNames, staleTime: 10 * 60_000 });
  useLive(['leads'], [['leads']]);
  const all = leads.data ?? [];
  const g = groupLeads(all, today);
  const searching = q.trim().length > 0;
  const base = searching ? searchLeads(all, q) : g[tab];
  const counts = useMemo(() => {
    const c = Object.fromEntries(MARKS.map((m) => [m, 0])) as Record<LeadMark, number>;
    for (const l of base) c[leadMark(l)]++;
    return c;
  }, [base]);
  const list = only ? base.filter((l) => leadMark(l) === only) : base;
  const who = (id: string | null) => (id === me.id ? 'you' : names.data?.find((n) => n.id === id)?.full_name);
  const tabInfo = TABS.find((t) => t.key === tab)!;

  return (
    <>
      {header?.(all)}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, height: 50, paddingHorizontal: 14, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1.5, borderColor: colors.line }}>
        <Icon name="search" size={18} />
        <TextInput value={q} onChangeText={(v) => { setQ(v); setOnly(null); }} placeholder="Search name, number or place" placeholderTextColor={colors.grey}
          style={{ flex: 1, fontFamily: fonts.body, fontSize: 16, color: colors.black }} accessibilityLabel="Search leads" testID="lead-search" autoCorrect={false} />
        {q ? <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQ('')} hitSlop={8}><Icon name="x" size={18} /></Pressable> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="New lead" icon="plus" kind="secondary" size="md" onPress={() => setAdding(true)} testID="add-lead" style={{ flex: 1 }} />
        <Button title="Send offer" icon="chat" kind="dark" size="md" onPress={() => router.push(`${detailHref('offer')}?tab=${tab}`)} testID="send-offer" style={{ flex: 1 }} />
      </View>

      {!searching ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }} accessibilityRole="tablist">
          {TABS.map((t) => {
            const on = t.key === tab;
            const n = g[t.key].length;
            return (
              <Pressable key={t.key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={`${t.label}, ${n}`} testID={`tab-${t.key}`}
                onPress={() => { setTab(t.key); setOnly(null); }}
                style={({ pressed }) => ({ flexBasis: '31%', flexGrow: 1, minWidth: 100, padding: 12, borderRadius: 16, backgroundColor: on ? colors.black : t.bg, borderWidth: 2, borderColor: on ? colors.black : 'transparent', transform: [{ scale: pressed ? 0.97 : 1 }] })}>
                <T style={{ fontFamily: fonts.headingHeavy, fontSize: 26, lineHeight: 30, color: on ? colors.yellow : t.color }}>{n}</T>
                <T style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: on ? colors.white : colors.black }}>{t.label}</T>
                <T style={{ fontSize: 11, color: on ? '#CFCFCB' : colors.grey }}>{t.sub}</T>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <T v="bodyBold" style={{ fontSize: 15 }}>{searching ? `${base.length} found for “${q.trim()}”` : `${tabInfo.label} · ${g[tab].length}`}</T>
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
      {leads.isLoading ? <><Skeleton h={90} /><Skeleton h={90} /><Skeleton h={90} /></> : leads.error ? <ErrorBox message={toAppError(leads.error).message} onRetry={() => leads.refetch()} /> : !list.length ? (
        <Empty icon={searching ? 'search' : 'phone'} title={searching ? 'No lead matches' : tab === 'new' ? 'No new leads' : tab === 'today' ? 'All done for today' : 'Nothing here'}
          text={searching ? 'Try part of the name, the last digits of the number, or the place.' : tab === 'new' ? 'New leads from uploads, Meta ads and “New lead” appear here, newest on top.' : undefined} />
      ) : (
        <View style={{ gap: 10 }}>
          {list.map((l) => (
            <LeadCard key={l.id} lead={l} caller={l.last_called_by ? who(l.last_called_by) : undefined}
              onPress={() => router.push(detailHref(l.id))}
              onWhatsApp={() => setChat(l)}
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
          toast(o.booked ? 'Job booked and sent to the technician' : o.outcome === 'converted' ? 'Marked confirmed' : 'Call saved', 'ok');
          await qc.invalidateQueries({ queryKey: ['leads'] });
          if (o.bill) router.push(`/bill/new?lead=${id}`);
        }} />
      ) : null}
      {chat ? <WhatsAppSheet lead={chat} visible onClose={() => setChat(null)} /> : null}
      <AddLeadSheet visible={adding} onClose={() => setAdding(false)} onDone={(id) => { setAdding(false); router.push(detailHref(id)); }} />
    </>
  );
}
