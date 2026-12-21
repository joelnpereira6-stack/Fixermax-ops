import { useState } from 'react';
import { Linking, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { setJobStatus } from '@/api/jobs';
import { listDocuments } from '@/api/documents';
import { toAppError } from '@/api/errors';
import { nextAction } from '@/domain/jobs';
import { missingPhotos } from '@/domain/jobs';
import { useSession } from '@/session/SessionProvider';
import { getFix, LocationError, LOCATION_HELP } from '@/lib/location';
import { colors } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { StatusPill } from '@/ui/Pill';
import { Icon } from '@/ui/Icon';
import { ErrorBox, Notice, Skeleton } from '@/ui/States';
import { PhotoPicker } from '@/ui/PhotoPicker';
import { useToast } from '@/ui/Toast';
import { waLink } from '@/lib/whatsapp';
import { Stepper } from '@/features/jobs/Stepper';
import { useJob } from '@/features/jobs/useJob';
import { useDraft } from '@/features/tech/useDraft';
import { uploadPending } from '@/features/tech/uploadPending';
import type { DraftPhoto } from '@/ui/PhotoPicker';

const EMPTY: DraftPhoto[] = [];

export default function JobDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { onError } = useSession();
  const qc = useQueryClient();
  const toast = useToast();
  const { job, events, photos } = useJob(id, { mine: true });
  const [sitePhotos, setSitePhotos, clearSite] = useDraft<DraftPhoto[]>(`site:${id}`, EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const j = job.data;
  if (job.isLoading || !j) {
    return <Screen back title="Job">{job.error ? <ErrorBox message={toAppError(job.error).message} onRetry={() => job.refetch()} /> : <><Skeleton h={180} /><Skeleton h={220} /></>}</Screen>;
  }
  const action = nextAction(j.status);
  const savedSite = (photos.data ?? []).filter((p) => p.step === 'reached_site');
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['job', id] }), qc.invalidateQueries({ queryKey: ['jobs'] })]);

  const run = async () => {
    setError(null);
    if (action === 'complete') { router.push(`/tech/jobs/${id}/complete`); return; }
    if (action === 'make_bill') { router.push(`/bill/new?job=${id}`); return; }
    setBusy(true);
    try {
      if (action === 'accept') {
        await setJobStatus(id, 'accepted');
        toast('Job accepted', 'ok');
      } else if (action === 'reached_site') {
        if (missingPhotos('reached_site', j.photos_required_reached, savedSite.length + sitePhotos.length)) {
          setError('Add at least one photo of the site first'); return;
        }
        const fix = await getFix();
        await uploadPending(sitePhotos, { table: 'jobs', id, step: 'reached_site' }, setSitePhotos);
        await setJobStatus(id, 'reached_site', { lat: fix.lat, lng: fix.lng });
        clearSite();
        toast('Arrival recorded', 'ok');
      }
      await refresh();
    } catch (e) {
      if (e instanceof LocationError) setError(LOCATION_HELP[e.code]);
      else { const err = toAppError(e); if (err.code === 'inactive') await onError(e); else setError(err.message); }
    } finally {
      setBusy(false);
    }
  };

  const findBill = async () => {
    const docs = await listDocuments({ jobId: id, kind: 'invoice' });
    if (docs[0]) router.push(`/bill/${docs[0].id}`);
  };

  const navigate = () => Linking.openURL(j.map_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(j.address ?? j.customer_name)}`);
  const label: Record<string, string> = { accept: 'Accept job', reached_site: "I've reached the site", complete: 'Complete work', make_bill: 'Make bill' };
  const icon = { accept: 'check', reached_site: 'pin', complete: 'check', make_bill: 'receipt' } as const;

  return (
    <Screen back title={`Job #FX-${j.job_no}`} right={<StatusPill status={j.status} />}
      footer={action ? (
        <>
          <Button title={label[action]} icon={icon[action]} onPress={run} loading={busy} testID="job-action" />
          {action === 'reached_site' ? <T v="small" style={{ textAlign: 'center' }}>Your location is recorded when you tap</T> : null}
        </>
      ) : j.status === 'billed' ? <Button title="View bill" icon="receipt" kind="dark" onPress={findBill} /> : undefined}>
      <Card pad={18}>
        <View style={{ gap: 4 }}>
          <T v="title">{j.customer_name}</T>
          <T v="muted">{[j.job_type, j.ac_tonnage && `${j.ac_tonnage} ton`, j.ac_type, j.ac_brand].filter(Boolean).join(' · ')}</T>
        </View>
        {j.address ? (
          <View style={{ flexDirection: 'row', gap: 8 }}><Icon name="pin" size={18} color={colors.grey} /><T style={{ flex: 1 }}>{j.address}</T></View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Navigate" icon="nav" kind="secondary" size="md" onPress={navigate} style={{ flex: 1 }} />
          {j.customer_phone && !j.contact_hidden ? (
            <Button title="Call" icon="phone" kind="secondary" size="md" onPress={() => Linking.openURL(`tel:${j.customer_phone}`)} style={{ flex: 1 }} />
          ) : null}
          {j.customer_phone && !j.contact_hidden && waLink(j.customer_phone) ? (
            <Button title="WhatsApp" icon="chat" kind="secondary" size="md" onPress={() => Linking.openURL(waLink(j.customer_phone)!)} style={{ flex: 1 }} />
          ) : null}
        </View>
        {j.contact_hidden || !j.customer_phone ? <Notice icon="lock" text="Customer contact is hidden 24 hours after the job is finished." /> : null}
        {j.notes ? <Notice icon="file" tone="info" text={j.notes} /> : null}
      </Card>
      <Card pad={18}>
        <T v="label">Progress</T>
        <Stepper status={j.status} events={events.data ?? []} createdAt={j.created_at} />
      </Card>
      {action === 'reached_site' ? (
        <Card pad={18}>
          {j.photos_required_reached ? <Notice icon="camera" text="Photos are required on arrival for this job" /> : null}
          <PhotoPicker label="Site photos" photos={sitePhotos} onChange={setSitePhotos} required={j.photos_required_reached} existing={savedSite.map((p) => p.url).filter(Boolean) as string[]} />
        </Card>
      ) : (photos.data?.length ? (
        <Card pad={18}><PhotoPicker label="Photos" photos={[]} onChange={() => undefined} existing={photos.data.map((p) => p.url).filter(Boolean) as string[]} /></Card>
      ) : null)}
      {j.work_done?.length || j.work_notes ? (
        <Card pad={18}>
          <T v="label">Work done</T>
          {j.work_done?.length ? <T>{j.work_done.join(' · ')}</T> : null}
          {j.work_notes ? <T v="muted">{j.work_notes}</T> : null}
          {j.parts_used ? <T v="small">Parts: {j.parts_used}</T> : null}
        </Card>
      ) : null}
      {error ? <ErrorBox message={error} onRetry={action === 'reached_site' || action === 'accept' ? run : undefined} /> : null}
    </Screen>
  );
}
