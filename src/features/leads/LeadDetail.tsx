import { useState } from 'react';
import { Linking, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { convertLead, getLead, leadCalls, markCalled, staffNames } from '@/api/leads';
import { listStaff } from '@/api/users';
import { toAppError } from '@/api/errors';
import { leadMark, MARK, OUTCOME_LABEL } from '@/domain/leads';
import { Pill } from '@/ui/Pill';
import { fmtDay, fmtTime } from '@/lib/dates';
import { colors } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { Sheet } from '@/ui/Sheet';
import { ErrorBox, Skeleton } from '@/ui/States';
import { useToast } from '@/ui/Toast';
import { TechPicker } from '@/features/admin/TechPicker';
import { OutcomeSheet } from './OutcomeSheet';
import { getCustomer } from '@/api/customers';
import { useMe } from '@/session/SessionProvider';
import { Icon } from '@/ui/Icon';
import { Pressable } from 'react-native';
import { CustomerEditSheet } from '@/features/customers/CustomerEditSheet';
import { DeleteButton } from '@/features/admin/DeleteButton';
import { reopenLead } from '@/api/edits';
import { ConfirmSheet } from '@/ui/ConfirmSheet';
import { fonts } from '@/theme/tokens';
import { BookingCard } from './BookingCard';
import { EditLeadSheet } from './EditLeadSheet';
import { leadOffers } from '@/api/offers';
import { WhatsAppSheet } from '@/features/offers/WhatsAppSheet';

export function LeadDetail({ id, canConvert }: { id: string; canConvert: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const lead = useQuery({ queryKey: ['leads', 'one', id], queryFn: () => getLead(id) });
  const calls = useQuery({ queryKey: ['leads', 'calls', id], queryFn: () => leadCalls(id) });
  const techs = useQuery({ queryKey: ['staff', 'technician'], queryFn: () => listStaff('technician'), enabled: canConvert });
  const me = useMe();
  const names = useQuery({ queryKey: ['staff-names'], queryFn: staffNames, staleTime: 10 * 60_000 });
  const who = (id: string) => (id === me.id ? 'You' : names.data?.find((n) => n.id === id)?.full_name ?? '');
  const [outcome, setOutcome] = useState(false);
  const [details, setDetails] = useState(false);
  const cust = useQuery({ queryKey: ['customer', 'row', lead.data?.customer_id], queryFn: () => getCustomer(lead.data!.customer_id!), enabled: !!lead.data?.customer_id });
  const [convert, setConvert] = useState(false);
  const [chat, setChat] = useState(false);
  const offers = useQuery({ queryKey: ['leads', 'offers', id], queryFn: () => leadOffers(id) });
  const [editing, setEditing] = useState(false);
  const [reopen, setReopen] = useState(false);
  const [tech, setTech] = useState('');
  const [busy, setBusy] = useState(false);
  const l = lead.data;
  if (!l) return <Screen back title="Lead">{lead.isLoading ? <Skeleton h={200} /> : <ErrorBox message={lead.error ? toAppError(lead.error).message : 'Lead not found'} />}</Screen>;
  const doConvert = async () => {
    setBusy(true);
    try {
      const job = await convertLead(l.id, tech || null, null);
      await qc.invalidateQueries({ queryKey: ['leads'] });
      setConvert(false);
      toast('Job created', 'ok');
      router.push(`/admin/jobs/${job.id}`);
    } catch (e) {
      toast(toAppError(e).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const open = l.status === 'new' || l.status === 'follow_up';
  return (
    <Screen back title={l.name}
      footer={<>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Make bill" icon="receipt" kind="secondary" onPress={() => router.push(`/bill/new?lead=${l.id}`)} style={{ flex: 1 }} testID="lead-bill" />
          {open ? <Button title="Call now" icon="phone" onPress={() => { markCalled(l.id).then(() => qc.invalidateQueries({ queryKey: ['leads'] })).catch(() => undefined); Linking.openURL(`tel:${l.phone}`); setOutcome(true); }} style={{ flex: 1 }} /> : null}
        </View>
        {canConvert && l.status === 'converted' && !l.converted_job_id ? <Button title="Create job" icon="brief" kind="dark" onPress={() => setConvert(true)} /> : null}
      </>}>
      <Card pad={18}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T v="title" style={{ flex: 1 }}>{l.name}</T>
          <Pill text={MARK[leadMark(l)].label} bg={MARK[leadMark(l)].bg} fg={MARK[leadMark(l)].fg} />
        </View>
        <T style={{ fontFamily: fonts.bodyBold, fontSize: 18 }} selectable>{l.phone.length === 10 ? `${l.phone.slice(0, 5)} ${l.phone.slice(5)}` : l.phone}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name="pin" size={16} />
          <T style={{ fontFamily: fonts.bodyMedium, fontSize: 16, flex: 1 }}>{l.area || 'No location yet'}</T>
        </View>
        {l.notes ? <T>{l.notes}</T> : null}
        {l.follow_up_on && l.status === 'follow_up' ? <T v="small">Call back on {fmtDay(l.follow_up_on + 'T06:00:00Z')}</T> : null}
        <T v="small">{l.source ? `Source: ${l.source} · ` : ''}Came in {fmtDay(l.received_at ?? l.created_at)}, {fmtTime(l.received_at ?? l.created_at)}</T>
        {l.no_marketing ? <T v="small" style={{ color: colors.danger }}>Don't message: this customer asked not to get offers</T> : null}
        <Button title="WhatsApp" icon="chat" kind="secondary" size="md" onPress={() => setChat(true)} testID="lead-whatsapp" />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Edit lead" icon="file" kind="secondary" size="md" onPress={() => setEditing(true)} style={{ flex: 1 }} testID="edit-lead" />
          {!open ? <Button title="Re-open lead" icon="refresh" kind="secondary" size="md" onPress={() => setReopen(true)} style={{ flex: 1 }} testID="reopen-lead" /> : null}
        </View>
      </Card>
      {cust.data ? (
        <Card pad={18}>
          <T v="label">Customer</T>
          <Pressable disabled={!cust.data.map_url} onPress={() => cust.data?.map_url && Linking.openURL(cust.data.map_url)} style={{ flexDirection: 'row', gap: 8 }}>
            <Icon name="pin" size={18} color={colors.grey} />
            <T style={{ flex: 1, textDecorationLine: cust.data.map_url ? 'underline' : 'none' }}>
              {[cust.data.address, cust.data.area].filter(Boolean).join(', ') || 'No location yet. Ask the customer and add it.'}{cust.data.map_url ? '  ↗' : ''}
            </T>
          </Pressable>
          {cust.data.ac_units ? <T v="small">AC: {cust.data.ac_units}</T> : null}
          {cust.data.email ? <T v="small">{cust.data.email}</T> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Edit details" icon="file" kind="secondary" size="md" onPress={() => setDetails(true)} style={{ flex: 1 }} testID="lead-customer-details" />
            <Button title="Full profile" icon="user" kind="secondary" size="md" style={{ flex: 1 }}
              onPress={() => router.push(me.role === 'telecaller' ? `/calls/customer/${cust.data!.id}` : `/admin/customers/${cust.data!.id}`)} />
          </View>
        </Card>
      ) : null}
      <BookingCard leadId={l.id} office={canConvert} />
      <Card pad={18}>
        <T v="label">Calls</T>
        {calls.isLoading ? <Skeleton h={60} /> : !calls.data?.length ? <T v="muted">Not called yet</T> : calls.data.map((c) => (
          <View key={c.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line, gap: 2 }}>
            <T v="bodyBold">{OUTCOME_LABEL[c.outcome]}{c.follow_up_on ? ` · call on ${fmtDay(c.follow_up_on + 'T06:00:00Z')}` : ''}</T>
            <T v="small">{fmtDay(c.at)}, {fmtTime(c.at)}{who(c.by_user) ? ` · ${who(c.by_user)}` : ''}{c.note ? ` · ${c.note}` : ''}</T>
            {c.tags?.length ? <T v="small">{c.tags.join(' · ')}</T> : null}
          </View>
        ))}
      </Card>
      {offers.data?.length ? (
        <Card pad={18}>
          <T v="label">Offers sent on WhatsApp</T>
          {offers.data.map((o) => (
            <View key={o.offer_id} style={{ gap: 2 }}>
              <T v="bodyBold">{o.title}</T>
              <T v="small">{fmtDay(o.at)}, {fmtTime(o.at)}{o.by_user && who(o.by_user) ? ` · ${who(o.by_user)}` : ''}</T>
            </View>
          ))}
        </Card>
      ) : null}
      <WhatsAppSheet lead={l} visible={chat} onClose={() => setChat(false)} />
      <DeleteButton table="leads" id={l.id} what="lead" />
      <OutcomeSheet lead={l} visible={outcome} onClose={() => setOutcome(false)} onSaved={async (o) => { setOutcome(false); toast(o.booked ? 'Job booked and sent to the technician' : 'Call saved. Add any details the customer gave.', 'ok'); await qc.invalidateQueries({ queryKey: ['leads'] }); await qc.invalidateQueries({ queryKey: ['customer'] }); if (o.bill) router.push(`/bill/new?lead=${l.id}`); else if (cust.data) setDetails(true); }} />
      <EditLeadSheet lead={l} visible={editing} onClose={() => setEditing(false)} office={me.role === 'main_admin' || me.role === 'manager'} />
      <ConfirmSheet visible={reopen} onClose={() => setReopen(false)} title="Re-open this lead?" confirm="Re-open"
        text={l.status === 'converted'
          ? 'The lead goes back to Call back for today. If its job has not started yet, that job is cancelled. A finished job stays as it is, and confirming again books a new job.'
          : 'The lead goes back to Call back for today so it can be called again.'}
        onConfirm={async () => {
          try { await reopenLead(l.id, null); await qc.invalidateQueries({ queryKey: ['leads'] }); await qc.invalidateQueries({ queryKey: ['jobs'] }); toast('Lead re-opened', 'ok'); }
          catch (e) { toast(toAppError(e).message, 'error'); }
        }} />
      {cust.data ? <CustomerEditSheet customer={cust.data} visible={details} onClose={() => setDetails(false)} /> : null}
      <Sheet visible={convert} onClose={() => setConvert(false)} title="Create job" footer={<Button title="Create job" onPress={doConvert} loading={busy} />}>
        <T v="muted">Name, phone and area come from the lead. You can add the date and AC details on the job.</T>
        <TechPicker techs={techs.data ?? []} value={tech} onChange={setTech} />
      </Sheet>
    </Screen>
  );
}
