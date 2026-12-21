import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { setJobStatus } from '@/api/jobs';
import { toAppError } from '@/api/errors';
import { missingPhotos } from '@/domain/jobs';
import { useSession } from '@/session/SessionProvider';
import { getFix, LocationError, LOCATION_HELP } from '@/lib/location';
import { colors, fonts } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { T } from '@/ui/Text';
import { Field } from '@/ui/Field';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { ErrorBox, Skeleton } from '@/ui/States';
import { PhotoPicker, type DraftPhoto } from '@/ui/PhotoPicker';
import { useToast } from '@/ui/Toast';
import { useJob } from '@/features/jobs/useJob';
import { WORK_TYPES } from '@/features/jobs/workTypes';
import { useDraft } from '@/features/tech/useDraft';
import { uploadPending } from '@/features/tech/uploadPending';

type Draft = { work: string[]; notes: string; parts: string; photos: DraftPhoto[] };
const EMPTY: Draft = { work: [], notes: '', parts: '', photos: [] };

export default function CompleteJob() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { onError } = useSession();
  const qc = useQueryClient();
  const toast = useToast();
  const { job, photos } = useJob(id);
  const [d, setD, clear] = useDraft<Draft>(`complete:${id}`, EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const j = job.data;
  if (!j) return <Screen back title="Complete work"><Skeleton h={300} /></Screen>;
  const saved = (photos.data ?? []).filter((p) => p.step === 'complete');

  const toggle = (w: string) => setD((x) => ({ ...x, work: x.work.includes(w) ? x.work.filter((y) => y !== w) : [...x.work, w] }));

  const submit = async () => {
    setError(null);
    if (!d.work.length && !d.notes.trim()) { setError('Pick what you did or write a note'); return; }
    if (missingPhotos('complete', j.photos_required_complete, saved.length + d.photos.length)) { setError('Add at least one photo of the finished work'); return; }
    setBusy(true);
    try {
      const fix = await getFix();
      await uploadPending(d.photos, { table: 'jobs', id, step: 'complete' }, (p) => setD((x) => ({ ...x, photos: p })));
      await setJobStatus(id, 'completed', { lat: fix.lat, lng: fix.lng, workDone: d.work, workNotes: d.notes.trim() || undefined, parts: d.parts.trim() || undefined });
      clear();
      await Promise.all([qc.invalidateQueries({ queryKey: ['job', id] }), qc.invalidateQueries({ queryKey: ['jobs'] })]);
      toast('Work submitted', 'ok');
      router.replace(`/tech/jobs/${id}`);
    } catch (e) {
      if (e instanceof LocationError) setError(LOCATION_HELP[e.code]);
      else { const err = toAppError(e); if (err.code === 'inactive') await onError(e); else setError(err.message); }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen back title={`Complete work · ${j.customer_name}`} footer={<Button title="Submit work" icon="check" onPress={submit} loading={busy} testID="submit-work" />}>
      <T v="title" accessibilityRole="header">What did you do?</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {WORK_TYPES.map((w) => {
          const on = d.work.includes(w);
          return (
            <Pressable key={w} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggle(w)}
              style={{ height: 38, paddingHorizontal: 14, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: on ? colors.black : colors.white, borderWidth: 1.5, borderColor: on ? colors.black : colors.line }}>
              {on ? <Icon name="check" size={15} color={colors.yellow} stroke={3} /> : null}
              <T style={{ fontFamily: fonts.bodyMedium, fontSize: 14, color: on ? colors.white : colors.black }}>{w}</T>
            </Pressable>
          );
        })}
      </View>
      <Field label="Notes" multiline value={d.notes} onChangeText={(t) => setD((x) => ({ ...x, notes: t }))} placeholder="e.g. 4 m copper pipe (5/8 + 3/8), 1 core cut" />
      <Field label="Parts used" value={d.parts} onChangeText={(t) => setD((x) => ({ ...x, parts: t }))} placeholder="e.g. Capacitor 45 µF" />
      <PhotoPicker photos={d.photos} onChange={(p) => setD((x) => ({ ...x, photos: p }))} required={j.photos_required_complete} existing={saved.map((p) => p.url).filter(Boolean) as string[]} />
      {error ? <ErrorBox message={error} onRetry={error.startsWith('Add') || error.startsWith('Pick') ? undefined : submit} /> : null}
    </Screen>
  );
}
