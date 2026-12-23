import { useState } from 'react';
import { Linking, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { convertLead, getLead, leadCalls, markCalled } from '@/api/leads';
import { listStaff } from '@/api/users';
import { toAppError } from '@/api/errors';
import { OUTCOME_LABEL } from '@/domain/leads';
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

export function LeadDetail({ id, canConvert }: { id: string; canConvert: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const lead = useQuery({ queryKey: ['leads', 'one', id], queryFn: () => getLead(id) });
  const calls = useQuery({ queryKey: ['leads', 'calls', id], queryFn: () => leadCalls(id) });
  const techs = useQuery({ queryKey: ['staff', 'technician'], queryFn: () => listStaff('technician'), enabled: canConvert });
  const me = useMe();
  const [outcome, setOutcome] = useState(false);
  const [details, setDetails] = useState(false);
  const cust = useQuery({ queryKey: ['customer', 'row', lead.data?.customer_id], queryFn: () => getCustomer(lead.data!.customer_id!), enabled: !!lead.data?.customer_id });
  const [convert, setConvert] = useState(false);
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
        {open ? <Button title="Call now" icon="phone" onPress={() => { markCalled(l.id).catch(() => undefined); Linking.openURL(`tel:${l.phone}`); setOutcome(true); }} /> : null}
        {canConvert && l.status === 'converted' && !l.converted_job_id ? <Button title="Create job" icon="brief" kind="dark" onPress={() => setConvert(true)} /> : null}
        {l.converted_job_id && canConvert ? <Button title="Open job" icon="brief" kind="dark" onPress={() => router.push(`/admin/jobs/${l.converted_job_id}`)} /> : null}
      </>}>
      <Card pad={18}>
        <T v="title">{l.name}</T>
        <T v="muted">{l.phone}{l.area ? ` · ${l.area}` : ''}</T>
        {l.notes ? <T>{l.notes}</T> : null}
        {l.source ? <T v="small">Source: {l.source}</T> : null}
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
      <Card pad={18}>
        <T v="label">Calls</T>
        {calls.isLoading ? <Skeleton h={60} /> : !calls.data?.length ? <T v="muted">Not called yet</T> : calls.data.map((c) => (
          <View key={c.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line, gap: 2 }}>
            <T v="bodyBold">{OUTCOME_LABEL[c.outcome]}{c.follow_up_on ? ` · call on ${fmtDay(c.follow_up_on + 'T06:00:00Z')}` : ''}</T>
            <T v="small">{fmtDay(c.at)}, {fmtTime(c.at)}{c.note ? ` · ${c.note}` : ''}</T>
          </View>
        ))}
      </Card>
      <DeleteButton table="leads" id={l.id} what="lead" />
      <OutcomeSheet lead={l} visible={outcome} onClose={() => setOutcome(false)} onSaved={async (o) => { setOutcome(false); toast(o.booked ? 'Job booked and sent to the technician' : 'Call saved. Add any details the customer gave.', 'ok'); await qc.invalidateQueries({ queryKey: ['leads'] }); if (cust.data) setDetails(true); }} />
      {cust.data ? <CustomerEditSheet customer={cust.data} visible={details} onClose={() => setDetails(false)} /> : null}
      <Sheet visible={convert} onClose={() => setConvert(false)} title="Create job" footer={<Button title="Create job" onPress={doConvert} loading={busy} />}>
        <T v="muted">Name, phone and area come from the lead. You can add the date and AC details on the job.</T>
        <TechPicker techs={techs.data ?? []} value={tech} onChange={setTech} />
      </Sheet>
    </Screen>
  );
}
