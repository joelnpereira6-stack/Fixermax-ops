import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { updateJobDetails, type JobPatch } from '@/api/edits';
import { toAppError } from '@/api/errors';
import type { Job, Profile } from '@/api/types';
import { combineIST, splitIST } from '@/lib/calendar';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { DateField, slotLabel, TIME_SLOTS } from '@/ui/DateField';
import { Field } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';
import { T } from '@/ui/Text';
import { useToast } from '@/ui/Toast';
import { TechPicker } from '@/features/admin/TechPicker';

/** Office: change anything on an open job: customer, phone, address, map, work, date, time, technician. */
export function JobEditSheet({ job, techs, visible, onClose }: { job: Job; techs: Profile[]; visible: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ name: '', phone: '', address: '', map: '', type: '', notes: '', day: null as string | null, time: '10:00', tech: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    const s = job.scheduled_at ? splitIST(job.scheduled_at) : null;
    setF({ name: job.customer_name, phone: job.customer_phone, address: job.address ?? '', map: job.map_url ?? '', type: job.job_type ?? '', notes: job.notes ?? '',
      day: s?.day ?? null, time: s?.time ?? '10:00', tech: job.technician_id ?? '' });
    setError(null);
  }, [visible, job]);
  const save = async () => {
    setError(null);
    if (!f.name.trim()) { setError('Enter the customer name'); return; }
    const p: JobPatch = {};
    if (f.name.trim() !== job.customer_name) p.customer_name = f.name.trim();
    if (f.phone.replace(/\D/g, '').slice(-10) !== job.customer_phone) p.customer_phone = f.phone;
    if (f.address.trim() !== (job.address ?? '')) p.address = f.address.trim();
    if (f.map.trim() !== (job.map_url ?? '')) p.map_url = f.map.trim();
    if (f.type.trim() && f.type.trim() !== job.job_type) p.job_type = f.type.trim();
    if (f.notes.trim() !== (job.notes ?? '')) p.notes = f.notes.trim();
    const when = f.day ? combineIST(f.day, f.time) : null;
    if ((when ?? null) !== (job.scheduled_at ? new Date(job.scheduled_at).toISOString() : null)) p.scheduled_at = when;
    if (f.tech !== (job.technician_id ?? '')) p.technician_id = f.tech || null;
    if (!Object.keys(p).length) { onClose(); return; }
    setBusy(true);
    try {
      await updateJobDetails(job.id, p);
      await Promise.all([qc.invalidateQueries({ queryKey: ['job', job.id] }), qc.invalidateQueries({ queryKey: ['jobs'] }), qc.invalidateQueries({ queryKey: ['leads'] })]);
      toast(p.technician_id !== undefined ? 'Job updated. The new technician sees it now.' : 'Job updated', 'ok');
      onClose();
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };
  const slots = TIME_SLOTS.includes(f.time) ? TIME_SLOTS : [...TIME_SLOTS, f.time].sort();
  return (
    <Sheet visible={visible} onClose={onClose} title={`Edit job #FX-${job.job_no}`} footer={<Button title="Save changes" icon="check" onPress={save} loading={busy} testID="save-job-edit" />}>
      <Field label="Customer name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} autoCapitalize="words" testID="job-edit-name" />
      <Field label="Phone number" value={f.phone} onChangeText={(v) => setF({ ...f, phone: v })} keyboardType="phone-pad" testID="job-edit-phone" />
      <Field label="Address" value={f.address} onChangeText={(v) => setF({ ...f, address: v })} multiline testID="job-edit-address" />
      <Field label="Google Maps link" value={f.map} onChangeText={(v) => setF({ ...f, map: v })} autoCapitalize="none" />
      <Field label="Work (e.g. service, gas refill, installation)" value={f.type} onChangeText={(v) => setF({ ...f, type: v })} />
      <Field label="Notes for the technician" value={f.notes} onChangeText={(v) => setF({ ...f, notes: v })} multiline />
      <DateField label="Job date" value={f.day} onChange={(d) => setF({ ...f, day: d })} optional testID="job-edit-date" />
      <T v="bodyBold" style={{ fontSize: 14 }}>Time</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{slots.map((t) => <Chip key={t} label={slotLabel(t)} on={f.time === t} onPress={() => setF({ ...f, time: t })} />)}</View>
      <TechPicker techs={techs} value={f.tech} onChange={(v) => setF({ ...f, tech: v })} />
      <T v="small">Changing the technician sends the job to the new person from the start.</T>
      {error ? <T style={{ color: '#B42318' }} accessibilityRole="alert">{error}</T> : null}
    </Sheet>
  );
}
