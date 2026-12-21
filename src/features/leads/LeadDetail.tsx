import { useState } from 'react';
import { Linking, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { convertLead, getLead, leadCalls } from '@/api/leads';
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

export function LeadDetail({ id, canConvert }: { id: string; canConvert: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const lead = useQuery({ queryKey: ['leads', 'one', id], queryFn: () => getLead(id) });
  const calls = useQuery({ queryKey: ['leads', 'calls', id], queryFn: () => leadCalls(id) });
  const techs = useQuery({ queryKey: ['staff', 'technician'], queryFn: () => listStaff('technician'), enabled: canConvert });
  const [outcome, setOutcome] = useState(false);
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
        {open ? <Button title="Call now" icon="phone" onPress={() => { Linking.openURL(`tel:${l.phone}`); setOutcome(true); }} /> : null}
        {canConvert && l.status === 'converted' && !l.converted_job_id ? <Button title="Create job" icon="brief" kind="dark" onPress={() => setConvert(true)} /> : null}
        {l.converted_job_id && canConvert ? <Button title="Open job" icon="brief" kind="dark" onPress={() => router.push(`/admin/jobs/${l.converted_job_id}`)} /> : null}
      </>}>
      <Card pad={18}>
        <T v="title">{l.name}</T>
        <T v="muted">{l.phone}{l.area ? ` · ${l.area}` : ''}</T>
        {l.notes ? <T>{l.notes}</T> : null}
        {l.source ? <T v="small">Source: {l.source}</T> : null}
      </Card>
      <Card pad={18}>
        <T v="label">Calls</T>
        {calls.isLoading ? <Skeleton h={60} /> : !calls.data?.length ? <T v="muted">Not called yet</T> : calls.data.map((c) => (
          <View key={c.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line, gap: 2 }}>
            <T v="bodyBold">{OUTCOME_LABEL[c.outcome]}{c.follow_up_on ? ` · call on ${fmtDay(c.follow_up_on + 'T06:00:00Z')}` : ''}</T>
            <T v="small">{fmtDay(c.at)}, {fmtTime(c.at)}{c.note ? ` · ${c.note}` : ''}</T>
          </View>
        ))}
      </Card>
      <OutcomeSheet lead={l} visible={outcome} onClose={() => setOutcome(false)} onSaved={async () => { setOutcome(false); toast('Call saved', 'ok'); await qc.invalidateQueries({ queryKey: ['leads'] }); }} />
      <Sheet visible={convert} onClose={() => setConvert(false)} title="Create job" footer={<Button title="Create job" onPress={doConvert} loading={busy} />}>
        <T v="muted">Name, phone and area come from the lead. You can add the date and AC details on the job.</T>
        <TechPicker techs={techs.data ?? []} value={tech} onChange={setTech} />
      </Sheet>
    </Screen>
  );
}
