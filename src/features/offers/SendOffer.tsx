import { useMemo, useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { listLeads } from '@/api/leads';
import { markOfferSent, offerPhones, unmarkOfferSent } from '@/api/offers';
import { toAppError } from '@/api/errors';
import type { Lead, Offer } from '@/api/types';
import { fillMessage, offerRecipients, skippedText } from '@/domain/offers';
import { groupLeads } from '@/domain/parseLeads';
import { can } from '@/domain/roles';
import { posterFile } from '@/lib/openWhatsApp';
import { useToday } from '@/lib/useToday';
import { useMe } from '@/session/SessionProvider';
import { colors, fonts, radius } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Chip } from '@/ui/Chip';
import { Field } from '@/ui/Field';
import { Icon } from '@/ui/Icon';
import { Screen } from '@/ui/Screen';
import { Empty, ErrorBox, Notice, Skeleton } from '@/ui/States';
import { T } from '@/ui/Text';
import { useToast } from '@/ui/Toast';
import { OfferSheet } from './OfferSheet';
import { useOffers } from './useOffers';
import { useWhatsApp } from './useWhatsApp';

export type OfferTab = 'new' | 'today' | 'overdue' | 'upcoming' | 'confirmed' | 'closed';
const SECTIONS: { key: OfferTab | 'all'; label: string }[] = [
  { key: 'new', label: 'New' }, { key: 'today', label: 'Call back' }, { key: 'overdue', label: 'Overdue' }, { key: 'upcoming', label: 'Upcoming' },
  { key: 'confirmed', label: 'Confirmed' }, { key: 'closed', label: 'Not interested' }, { key: 'all', label: 'All leads' },
];
const spaced = (p: string) => (p.length === 10 ? `${p.slice(0, 5)} ${p.slice(5)}` : p);

/** Send one offer to a whole section: pick the offer, pick the people, then one chat at a time. */
export function SendOffer({ initialTab }: { initialTab?: string }) {
  const me = useMe();
  const office = can(me, 'edit', 'leads');
  const qc = useQueryClient();
  const toast = useToast();
  const today = useToday();
  const wa = useWhatsApp();
  const { offers, url } = useOffers();
  const leads = useQuery({ queryKey: ['leads', 'board'], queryFn: () => listLeads() });
  const [offerId, setOfferId] = useState<string | null>(null);
  const [tab, setTab] = useState<OfferTab | 'all'>(SECTIONS.find((s) => s.key === initialTab)?.key ?? 'new');
  const [place, setPlace] = useState('');
  const [off, setOff] = useState<Set<string>>(new Set());
  const [editing, setEditing] = useState<{ offer: Offer | null } | null>(null);
  const [run, setRun] = useState<{ offer: Offer; queue: Lead[]; i: number; last: Lead | null; sent: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const offer = offers.data?.find((o) => o.id === offerId) ?? null;
  const sent = useQuery({ queryKey: ['offers', 'phones', offerId], queryFn: () => offerPhones(offerId!), enabled: !!offerId, staleTime: 0 });
  const groups = useMemo(() => groupLeads(leads.data ?? [], today), [leads.data, today]);
  const inSection = tab === 'all' ? leads.data ?? [] : groups[tab];
  const p = place.trim().toLowerCase();
  const shown = p ? inSection.filter((l) => (l.area ?? '').toLowerCase().includes(p)) : inSection;
  const { ok, skipped } = useMemo(() => offerRecipients(shown, sent.data ?? []), [shown, sent.data]);
  const chosen = ok.filter((l) => !off.has(l.id));
  const ready = !!offer && !!sent.data;

  const flip = (id: string) => setOff((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const open = async (lead: Lead, again: boolean) => {
    if (!run) return;
    setBusy(true);
    let marked = false;
    try {
      const link = url(run.offer);
      if (run.offer.poster_path && !link) { toast('The poster is still loading. Try again in a moment.', 'info'); return; }
      const image = run.offer.poster_path && link ? await posterFile(run.offer.poster_path, link) : null;
      let already = false;
      const how = await wa.send({ phone: lead.phone, text: fillMessage(run.offer.message, lead.name), image }, again ? undefined : async () => {
        already = (await markOfferSent(run.offer.id, lead.id)).already;
        marked = !already;
        return !already;
      });
      if (already) { toast(`${lead.name} already got this offer from someone else`, 'info'); setRun((r) => r && { ...r, i: r.i + 1 }); return; }
      if (!how) return;
      if (how === 'share') toast('WhatsApp not found on this phone. Pick an app to send with.', 'info');
      if (!again) setRun((r) => r && { ...r, i: r.i + 1, last: lead, sent: r.sent + 1 });
    } catch (e) {
      if (marked) await unmarkOfferSent(run.offer.id, lead.id).catch(() => undefined); // WhatsApp did not open
      toast(toAppError(e).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const notSent = async () => {
    if (!run?.last) return;
    try {
      await unmarkOfferSent(run.offer.id, run.last.id);
      setRun({ ...run, last: null, sent: run.sent - 1 });
      toast('Marked as not sent', 'ok');
    } catch (e) { toast(toAppError(e).message, 'error'); }
  };
  const stop = async () => {
    setRun(null);
    await qc.invalidateQueries({ queryKey: ['leads'] });
    await qc.invalidateQueries({ queryKey: ['offers', 'phones'] });
  };

  if (run) {
    const next = run.queue[run.i];
    const total = run.queue.length;
    const lastCard = run.last ? (
      <Card pad={14}>
        <T v="bodyBold">Opened for {run.last.name}</T>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Open again" kind="secondary" size="md" disabled={busy} onPress={() => open(run.last!, true)} style={{ flex: 1 }} />
          <Button title="Not sent" kind="secondary" size="md" onPress={notSent} style={{ flex: 1 }} testID="not-sent" />
        </View>
      </Card>
    ) : null;
    if (!next) {
      return (
        <Screen title="Send offer" footer={<Button title="Done" icon="check" onPress={stop} testID="run-done" />}>
          <Empty icon="check" title="End of the list" text={`${run.offer.title}: opened for ${run.sent} of ${total} customers.`} />
          {lastCard}
        </Screen>
      );
    }
    return (
      <Screen title={run.offer.title}
        footer={<>
          <Button title={run.last ? 'Next: open WhatsApp' : 'Open WhatsApp'} icon="chat" onPress={() => { open(next, false); }} loading={busy} testID="run-open" />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Skip" kind="secondary" size="md" onPress={() => setRun({ ...run, i: run.i + 1 })} disabled={busy} style={{ flex: 1 }} testID="run-skip" />
            <Button title="Stop for now" kind="secondary" size="md" onPress={stop} disabled={busy} style={{ flex: 1 }} />
          </View>
        </>}>
        <T v="bodyBold" testID="run-progress">{run.i + 1} of {total}</T>
        <View style={{ height: 8, borderRadius: 999, backgroundColor: colors.line, overflow: 'hidden' }}>
          <View style={{ height: 8, width: `${Math.round((run.i / total) * 100)}%`, backgroundColor: colors.yellow }} />
        </View>
        {lastCard}
        <Card pad={18}>
          <T v="label">{run.last ? 'Next customer' : 'First customer'}</T>
          <T v="title">{next.name}</T>
          <T style={{ fontFamily: fonts.bodyBold }}>{spaced(next.phone)}</T>
          {next.area ? <T v="small">{next.area}</T> : null}
          {url(run.offer) ? <Image source={{ uri: url(run.offer)! }} resizeMode="contain" accessibilityLabel="Poster" style={{ width: '100%', height: 200, borderRadius: radius.md, backgroundColor: colors.bg }} /> : null}
          {run.offer.message ? <T>{fillMessage(run.offer.message, next.name)}</T> : null}
        </Card>
        <T v="small">Press Send in WhatsApp, then come back here for the next customer.</T>
        {wa.chooser}
      </Screen>
    );
  }

  return (
    <Screen back title="Send offer"
      footer={<Button title={!offer ? 'Pick an offer first' : !sent.data ? 'Checking who already got it…' : `Start sending · ${chosen.length}`} icon="chat" disabled={!ready || !chosen.length} testID="offer-start"
        onPress={() => { if (offer) setRun({ offer, queue: chosen, i: 0, last: null, sent: 0 }); }} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T v="heading">1. Offer</T>
        {office ? <Button title="New offer" icon="plus" kind="secondary" size="md" onPress={() => setEditing({ offer: null })} testID="offer-new" /> : null}
      </View>
      {offers.isLoading ? <Skeleton h={90} /> : offers.error ? <ErrorBox message={toAppError(offers.error).message} onRetry={() => offers.refetch()} />
        : !offers.data?.length ? <Notice icon="tag" tone="info" text={office ? 'No offers yet. Tap New offer to add a poster and message.' : 'No offers yet. Ask the office to add one.'} />
        : offers.data.map((o) => {
          const on = o.id === offerId;
          return (
            <Pressable key={o.id} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={o.title} onPress={() => setOfferId(o.id)} testID={`pick-${o.id}`}>
              <Card pad={12} style={{ flexDirection: 'row', alignItems: 'center', borderWidth: 2, borderColor: on ? colors.black : 'transparent' }}>
                {o.poster_path ? <Image source={url(o) ? { uri: url(o)! } : undefined} style={{ width: 60, height: 60, borderRadius: radius.sm, backgroundColor: colors.bg }} accessibilityLabel="Poster" />
                  : <View style={{ width: 60, height: 60, borderRadius: radius.sm, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}><Icon name="chat" color={colors.grey} /></View>}
                <View style={{ flex: 1, gap: 2 }}>
                  <T v="bodyBold">{o.title}</T>
                  {o.message ? <T v="small" numberOfLines={2}>{o.message}</T> : null}
                </View>
                {office ? <Button title="Edit" kind="ghost" size="md" onPress={() => setEditing({ offer: o })} /> : null}
              </Card>
            </Pressable>
          );
        })}

      <T v="heading">2. Customers</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {SECTIONS.map((s) => <Chip key={s.key} label={`${s.label} · ${s.key === 'all' ? (leads.data ?? []).length : groups[s.key].length}`} on={tab === s.key} onPress={() => setTab(s.key)} testID={`section-${s.key}`} />)}
      </View>
      <Field label="Only this place (optional)" value={place} onChangeText={setPlace} placeholder="e.g. Trivandrum" autoCorrect={false} testID="offer-place" />
      {skippedText(skipped) ? <Notice icon="users" tone="info" text={skippedText(skipped)!} /> : null}
      {leads.isLoading ? <Skeleton h={120} /> : leads.error ? <ErrorBox message={toAppError(leads.error).message} onRetry={() => leads.refetch()} />
        : sent.error ? <ErrorBox message={toAppError(sent.error).message} onRetry={() => sent.refetch()} />
        : !ok.length ? <Empty icon="users" title="Nobody to send to here" text="Pick another section or clear the place." /> : (
        <Card pad={6} style={{ gap: 0 }}>
          <Pressable accessibilityRole="button" testID="tick-all" onPress={() => setOff((s) => { const n = new Set(s); for (const l of ok) { if (chosen.length) n.add(l.id); else n.delete(l.id); } return n; })} style={{ padding: 12 }}>
            <T v="bodyBold">{chosen.length} of {ok.length} ticked · {chosen.length ? 'Untick all' : 'Tick all'}</T>
          </Pressable>
          {ok.map((l) => {
            const on = !off.has(l.id);
            return (
              <Pressable key={l.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${l.name}, ${spaced(l.phone)}`} onPress={() => flip(l.id)} testID={`tick-${l.id}`}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderTopWidth: 1, borderTopColor: colors.line }}>
                <View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: on ? colors.black : colors.lightGrey, backgroundColor: on ? colors.black : colors.white, alignItems: 'center', justifyContent: 'center' }}>
                  {on ? <Icon name="check" size={16} color={colors.yellow} stroke={3} /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <T v="bodyBold" numberOfLines={1}>{l.name}</T>
                  <T v="small" numberOfLines={1}>{[spaced(l.phone), l.area].filter(Boolean).join(' · ')}</T>
                </View>
              </Pressable>
            );
          })}
        </Card>
      )}
      {wa.appLabel ? <Button title={`Using ${wa.appLabel} · Change`} kind="ghost" size="md" onPress={wa.change} /> : null}
      {wa.chooser}
      <OfferSheet visible={!!editing} offer={editing?.offer ?? null} posterUrl={url(editing?.offer)} onClose={() => setEditing(null)} onSaved={(o) => { setEditing(null); setOfferId(o.id); }} />
    </Screen>
  );
}
