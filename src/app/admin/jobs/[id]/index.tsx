import { useState } from 'react';
import { Image, Linking, Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { setJobStatus, updateJob } from '@/api/jobs';
import { listDocuments } from '@/api/documents';
import { listStaff } from '@/api/users';
import { toAppError } from '@/api/errors';
import { can } from '@/domain/roles';
import { fmtDay, fmtTime } from '@/lib/dates';
import { useMe } from '@/session/SessionProvider';
import { colors, radius } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { StatusPill } from '@/ui/Pill';
import { Icon } from '@/ui/Icon';
import { Sheet } from '@/ui/Sheet';
import { ErrorBox, Notice, Skeleton } from '@/ui/States';
import { useToast } from '@/ui/Toast';
import { useJob } from '@/features/jobs/useJob';
import { timeline } from '@/features/admin/timeline';
import { TechPicker } from '@/features/admin/TechPicker';
import { useLive } from '@/features/admin/useLive';
import { NoAccess } from '@/features/NoAccess';
import { DeleteButton } from '@/features/admin/DeleteButton';

export default function AdminJob() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const { job, events, photos } = useJob(id);
  const techs = useQuery({ queryKey: ['staff', 'technician'], queryFn: () => listStaff('technician') });
  const bill = useQuery({ queryKey: ['docs', 'job', id], queryFn: () => listDocuments({ jobId: id, kind: 'invoice' }) });
  const [reassign, setReassign] = useState(false);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  useLive(['jobs', 'job_events'], [['job', id]]);
  if (!can(me, 'view', 'jobs')) return <NoAccess />;
  const j = job.data;
  if (!j) return <Screen back title="Job">{job.error ? <ErrorBox message={toAppError(job.error).message} onRetry={() => job.refetch()} /> : <Skeleton h={300} />}</Screen>;
  const edit = can(me, 'edit', 'jobs');
  const tech = techs.data?.find((t) => t.id === j.technician_id);
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['job', id] }), qc.invalidateQueries({ queryKey: ['jobs'] })]);

  const doReassign = async () => {
    setBusy(true);
    try { await updateJob(id, { technician_id: pick }); await refresh(); setReassign(false); toast('Technician changed', 'ok'); }
    catch (e) { toast(toAppError(e).message, 'error'); } finally { setBusy(false); }
  };
  const cancel = async () => {
    setBusy(true);
    try { await setJobStatus(id, 'cancelled', { note: 'Cancelled by office' }); await refresh(); toast('Job cancelled', 'ok'); }
    catch (e) { toast(toAppError(e).message, 'error'); } finally { setBusy(false); }
  };
  const open = j.status !== 'billed' && j.status !== 'cancelled';
  return (
    <Screen back title={`Job #FX-${j.job_no}`} right={<StatusPill status={j.status} />} contentStyle={{ maxWidth: 900 }}
      footer={j.status === 'completed' && can(me, 'edit', 'bills') ? <Button title="Make bill" icon="receipt" onPress={() => router.push(`/bill/new?job=${id}`)} />
        : bill.data?.[0] ? <Button title={`View bill ${bill.data[0].number}`} icon="receipt" kind="dark" onPress={() => router.push(`/bill/${bill.data![0].id}`)} /> : undefined}>
      <Card pad={18}>
        <T v="title">{j.customer_name}</T>
        <T v="muted">{[j.job_type, j.ac_tonnage && `${j.ac_tonnage} ton`, j.ac_type, j.ac_brand].filter(Boolean).join(' · ')}</T>
        {j.address ? <View style={{ flexDirection: 'row', gap: 8 }}><Icon name="pin" size={18} color={colors.grey} /><T style={{ flex: 1 }}>{j.address}</T></View> : null}
        <T v="small">{j.scheduled_at ? `${fmtDay(j.scheduled_at)}, ${fmtTime(j.scheduled_at)}` : 'No time set'} · {tech?.full_name ?? 'Unassigned'}</T>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <Button title="Call customer" icon="phone" kind="secondary" size="md" onPress={() => Linking.openURL(`tel:${j.customer_phone}`)} />
          {tech?.phone ? <Button title="Call technician" icon="phone" kind="secondary" size="md" onPress={() => Linking.openURL(`tel:${tech.phone}`)} /> : null}
        </View>
        {j.notes ? <Notice icon="file" tone="info" text={j.notes} /> : null}
      </Card>
      <Card pad={18}>
        <T v="label">Timeline</T>
        {timeline(j.created_at, events.data ?? []).map((e) => (
          <View key={e.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 10, height: 10, borderRadius: 999, backgroundColor: colors.black }} />
            <View style={{ flex: 1 }}><T v="bodyBold">{e.label}</T><T v="small">{fmtDay(e.at)}, {fmtTime(e.at)}{e.note ? ` · ${e.note}` : ''}</T></View>
            {e.map ? <Pressable accessibilityRole="link" accessibilityLabel={`${e.label} location on map`} onPress={() => Linking.openURL(e.map!)} style={{ flexDirection: 'row', gap: 4, alignItems: 'center', padding: 6 }}><Icon name="pin" size={16} /><T v="bodyBold" style={{ fontSize: 13, textDecorationLine: 'underline' }}>Map</T></Pressable> : null}
          </View>
        ))}
      </Card>
      {photos.data?.length ? (
        <Card pad={18}>
          <T v="label">Photos · {photos.data.length}</T>
          <ScrollView horizontal contentContainerStyle={{ gap: 10 }}>
            {photos.data.map((p) => p.url ? (
              <Pressable key={p.id} onPress={() => Linking.openURL(p.url!)} accessibilityRole="imagebutton" accessibilityLabel={`${p.step === 'complete' ? 'Completion' : 'Arrival'} photo`}>
                <Image source={{ uri: p.url }} style={{ width: 120, height: 120, borderRadius: radius.md, backgroundColor: colors.line }} />
                <T v="small" style={{ marginTop: 4 }}>{p.step === 'complete' ? 'Completed' : 'Arrival'}</T>
              </Pressable>
            ) : null)}
          </ScrollView>
        </Card>
      ) : null}
      {j.work_done?.length || j.work_notes ? (
        <Card pad={18}>
          <T v="label">Work done</T>
          {j.work_done?.length ? <T>{j.work_done.join(' · ')}</T> : null}
          {j.work_notes ? <T v="muted">{j.work_notes}</T> : null}
          {j.parts_used ? <T v="small">Parts: {j.parts_used}</T> : null}
        </Card>
      ) : null}
      {edit && open ? (
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <Button title="Change technician" icon="users" kind="secondary" size="md" onPress={() => { setPick(j.technician_id ?? ''); setReassign(true); }} />
          <Button title="Cancel job" icon="x" kind="danger" size="md" onPress={cancel} loading={busy} />
        </View>
      ) : null}
      <DeleteButton table="jobs" id={j.id} what="job" />
      <Sheet visible={reassign} onClose={() => setReassign(false)} title="Change technician" footer={<Button title="Save" onPress={doReassign} loading={busy} disabled={!pick} />}>
        <TechPicker techs={techs.data ?? []} value={pick} onChange={setPick} />
      </Sheet>
    </Screen>
  );
}
