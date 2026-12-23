import { useState } from 'react';
import { Image, Linking, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { customerReport } from '@/api/customers';
import { photoUrls } from '@/api/photos';
import { toAppError } from '@/api/errors';
import { STATUS_LABEL } from '@/domain/jobs';
import { OUTCOME_LABEL } from '@/domain/leads';
import { formatINR } from '@/domain/money';
import { fmtDate, fmtDay, fmtTime } from '@/lib/dates';
import { mapsLink } from '@/lib/location';
import { waLink } from '@/lib/whatsapp';
import { useMe } from '@/session/SessionProvider';
import { colors, fonts } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { Pill, StatusPill } from '@/ui/Pill';
import { Empty, ErrorBox, Skeleton } from '@/ui/States';
import { CustomerEditSheet } from './CustomerEditSheet';
import { DeleteButton } from '@/features/admin/DeleteButton';

const STEP_LABEL: Record<string, string> = { reached_site: 'On arrival', complete: 'After work' };

/** One customer's full record: details, every service with work, location and photos, bills and calls. */
export function CustomerProfile({ id }: { id: string }) {
  const me = useMe();
  const [edit, setEdit] = useState(false);
  const q = useQuery({ queryKey: ['customer', id], queryFn: () => customerReport(id) });
  const paths = (q.data?.jobs ?? []).flatMap((j) => j.photos.map((p) => p.path));
  const urls = useQuery({ queryKey: ['customer', id, 'photos', paths.length], queryFn: () => photoUrls(paths), enabled: paths.length > 0 });
  const r = q.data;
  if (!r) return <Screen back title="Customer">{q.error ? <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} /> : <Skeleton h={300} />}</Screen>;
  const c = r.customer;
  const wa = waLink(c.phone);
  const office = me.role === 'main_admin' || me.role === 'manager';

  return (
    <Screen back title={c.name} contentStyle={{ maxWidth: 900 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}>
      <Card pad={18}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
          <View style={{ width: 52, height: 52, borderRadius: 999, backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center' }}>
            <T style={{ fontFamily: fonts.heading, fontSize: 22 }}>{c.name.slice(0, 1).toUpperCase()}</T>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <T v="title">{c.name}</T>
            <T v="muted">{[c.phone, c.alt_phone].filter(Boolean).join(' · ')}</T>
            {c.email ? <T v="small">{c.email}</T> : null}
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {c.phone ? <Button title="Call" icon="phone" kind="secondary" size="md" onPress={() => Linking.openURL(`tel:${c.phone}`)} style={{ flexGrow: 1 }} /> : null}
          {wa ? <Button title="WhatsApp" icon="chat" kind="secondary" size="md" onPress={() => Linking.openURL(wa)} style={{ flexGrow: 1 }} /> : null}
          <Button title="Edit details" icon="file" size="md" onPress={() => setEdit(true)} style={{ flexGrow: 1 }} testID="edit-customer" />
        </View>
        <Info icon="pin" text={[c.address, c.area].filter(Boolean).join(', ') || 'No address yet'} link={c.map_url ?? undefined} />
        {c.ac_units ? <Info icon="wrench" text={`AC: ${c.ac_units}`} /> : null}
        {c.first_service_on || c.first_service_amount_paise != null ? (
          <Info icon="cal" text={`First service: ${c.first_service_on ? fmtDate(c.first_service_on) : '–'}${c.first_service_amount_paise != null ? ` · ${formatINR(c.first_service_amount_paise)}` : ''}`} />
        ) : null}
        {c.source ? <Info icon="tag" text={`Found us via ${c.source}`} /> : null}
        {c.notes ? <Info icon="file" text={c.notes} /> : null}
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Stat label="Services" value={String(r.jobs.length)} />
        <Stat label="Total billed" value={formatINR(r.total_billed_paise)} accent />
        <Stat label="Calls" value={String(r.calls.length)} />
        <Stat label="Last visit" value={r.jobs[0] ? fmtDay(r.jobs[0].completed_at ?? r.jobs[0].scheduled_at ?? r.jobs[0].created_at) : '–'} />
      </View>

      <T v="heading">Service history</T>
      {!r.jobs.length ? <Empty icon="brief" title="No services yet" /> : r.jobs.map((j) => (
        <Card key={j.id} pad={18}>
          <Pressable disabled={!office} onPress={() => router.push(`/admin/jobs/${j.id}`)} accessibilityRole={office ? 'link' : undefined}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}>
              <T v="bodyBold">#{j.job_no} · {j.job_type}</T>
              <T v="small">{fmtDate(j.completed_at ?? j.scheduled_at ?? j.created_at)}{j.technician ? ` · ${j.technician}` : ''}</T>
            </View>
            <StatusPill status={j.status} />
          </Pressable>
          {[j.ac_tonnage && `${j.ac_tonnage} ton`, j.ac_type, j.ac_brand].filter(Boolean).length ? <T v="small">{[j.ac_tonnage && `${j.ac_tonnage} ton`, j.ac_type, j.ac_brand].filter(Boolean).join(' · ')}</T> : null}
          {j.work_done?.length ? <T>{j.work_done.join(' · ')}</T> : null}
          {j.work_notes ? <T v="muted">{j.work_notes}</T> : null}
          {j.parts_used ? <T v="small">Parts: {j.parts_used}</T> : null}
          {j.reached?.lat != null && j.reached?.lng != null ? (
            <Info icon="pin" text={`Reached site at ${fmtTime(j.reached.at)}`} link={mapsLink(j.reached.lat, j.reached.lng)} />
          ) : j.address ? <Info icon="pin" text={j.address} link={j.map_url ?? undefined} /> : null}
          {j.photos.length ? (
            <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
              {j.photos.map((p) => {
                const u = urls.data?.[p.path];
                return (
                  <Pressable key={p.path} disabled={!u} onPress={() => u && Linking.openURL(u)} accessibilityLabel={`${STEP_LABEL[p.step ?? ''] ?? 'Photo'}, open`}>
                    <View style={{ width: 92, height: 92, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.line }}>
                      {u ? <Image source={{ uri: u }} style={{ width: 92, height: 92 }} /> : null}
                    </View>
                    <T v="small" style={{ fontSize: 11 }}>{STEP_LABEL[p.step ?? ''] ?? 'Photo'}</T>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}
        </Card>
      ))}

      {r.bills.length || r.quotes.length ? (
        <Card pad={18}>
          <T v="heading">Bills and quotes</T>
          {[...r.bills.map((b) => ({ ...b, kind: 'Invoice' as const })), ...r.quotes.map((b) => ({ ...b, kind: 'Quote' as const, payment_status: undefined }))].map((b) => (
            <Pressable key={b.id} disabled={!office} onPress={() => router.push(`/bill/${b.id}`)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line }}>
              <View style={{ flex: 1 }}><T v="bodyBold">{b.number}</T><T v="small">{b.kind} · {fmtDate(b.doc_date)}</T></View>
              {b.payment_status ? <Pill text={b.payment_status === 'paid' ? 'Paid' : b.payment_status === 'partly_paid' ? 'Part paid' : 'Not paid'} /> : null}
              <T v="bodyBold">{formatINR(b.total_paise)}</T>
            </Pressable>
          ))}
        </Card>
      ) : null}

      {r.calls.length ? (
        <Card pad={18}>
          <T v="heading">Calls</T>
          {r.calls.map((k, i) => (
            <View key={i} style={{ paddingVertical: 6 }}>
              <T v="bodyBold">{OUTCOME_LABEL[k.outcome]}{k.follow_up_on ? ` · call again ${fmtDay(k.follow_up_on)}` : ''}</T>
              <T v="small">{fmtDate(k.at)} {fmtTime(k.at)}{k.by ? ` · ${k.by}` : ''}{k.note ? ` · ${k.note}` : ''}</T>
            </View>
          ))}
        </Card>
      ) : null}
      <DeleteButton table="customers" id={c.id} what="customer" />
      <CustomerEditSheet customer={c} visible={edit} onClose={() => setEdit(false)} />
    </Screen>
  );
}

function Info({ icon, text, link }: { icon: 'pin' | 'wrench' | 'cal' | 'tag' | 'file'; text: string; link?: string }) {
  return (
    <Pressable disabled={!link} onPress={() => link && Linking.openURL(link)} accessibilityRole={link ? 'link' : undefined}
      style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start' }}>
      <Icon name={icon} size={18} color={colors.grey} />
      <T style={{ flex: 1, textDecorationLine: link ? 'underline' : 'none' }}>{text}{link ? '  ↗' : ''}</T>
    </Pressable>
  );
}
function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <View style={{ flexGrow: 1, flexBasis: 120, padding: 14, borderRadius: 16, backgroundColor: accent ? colors.yellow : colors.white, gap: 2 }}>
      <T v="small" style={{ color: accent ? colors.black : colors.grey }}>{label}</T>
      <T style={{ fontFamily: fonts.heading, fontSize: 20 }}>{value}</T>
    </View>
  );
}
