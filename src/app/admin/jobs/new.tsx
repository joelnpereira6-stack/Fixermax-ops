import { useState } from 'react';
import { Switch, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createJob } from '@/api/jobs';
import { listStaff } from '@/api/users';
import { toAppError } from '@/api/errors';
import { can } from '@/domain/roles';
import { istDate } from '@/lib/dates';
import { useMe, useSession } from '@/session/SessionProvider';
import { colors } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { Field } from '@/ui/Field';
import { Button } from '@/ui/Button';
import { T } from '@/ui/Text';
import { Segmented } from '@/ui/Segmented';
import { ErrorBox } from '@/ui/States';
import { useToast } from '@/ui/Toast';
import { TechPicker } from '@/features/admin/TechPicker';
import { toScheduledISO, validateJob, type JobFormErrors } from '@/features/admin/jobForm';
import { NoAccess } from '@/features/NoAccess';

const TYPES = ['Installation', 'Service', 'Repair', 'Gas filling', 'Uninstallation', 'Other'];

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <T v="bodyBold" style={{ flex: 1 }}>{label}</T>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} trackColor={{ true: colors.black, false: '#D6D6D2' }} thumbColor={value ? colors.yellow : colors.white} />
    </View>
  );
}

export default function NewJob() {
  const me = useMe();
  const { onError } = useSession();
  const qc = useQueryClient();
  const toast = useToast();
  const techs = useQuery({ queryKey: ['staff', 'technician'], queryFn: () => listStaff('technician') });
  const [v, setV] = useState({ customer_name: '', customer_phone: '', address: '', map_url: '', ac_brand: '', ac_type: 'Split', ac_tonnage: '1.5', job_type: 'Service', notes: '', technician_id: '', date: istDate(), time: '', photos_required_reached: false, photos_required_complete: true });
  const [errors, setErrors] = useState<JobFormErrors>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!can(me, 'edit', 'jobs')) return <NoAccess />;
  const set = (k: keyof typeof v) => (val: string | boolean) => setV((x) => ({ ...x, [k]: val }));

  const save = async () => {
    setError(null);
    const e = validateJob(v);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const job = await createJob({
        customer_name: v.customer_name.trim(), customer_phone: v.customer_phone.replace(/\D/g, '').slice(-10), address: v.address.trim() || null,
        map_url: v.map_url.trim() || null, ac_brand: v.ac_brand.trim() || null, ac_type: v.ac_type || null, ac_tonnage: v.ac_tonnage || null,
        job_type: v.job_type, scheduled_at: toScheduledISO(v.date, v.time), notes: v.notes.trim() || null, technician_id: v.technician_id,
        photos_required_reached: v.photos_required_reached, photos_required_complete: v.photos_required_complete,
      });
      await qc.invalidateQueries({ queryKey: ['jobs'] });
      toast('Job assigned', 'ok');
      router.replace(`/admin/jobs/${job.id}`);
    } catch (err) {
      const a = toAppError(err);
      if (a.code === 'inactive') await onError(err); else setError(a.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen back title="New job" footer={<Button title="Assign job" icon="check" onPress={save} loading={busy} testID="save-job" />}>
      <Card pad={18}>
        <T v="label">Customer</T>
        <Field label="Customer name" value={v.customer_name} onChangeText={set('customer_name')} error={errors.customer_name} />
        <Field label="Phone" value={v.customer_phone} onChangeText={set('customer_phone')} keyboardType="phone-pad" error={errors.customer_phone} />
        <Field label="Address" value={v.address} onChangeText={set('address')} multiline />
        <Field label="Google Maps link (optional)" value={v.map_url} onChangeText={set('map_url')} autoCapitalize="none" />
      </Card>
      <Card pad={18}>
        <T v="label">Work</T>
        <Segmented value={v.job_type} onChange={set('job_type')} options={TYPES.map((t) => ({ key: t, label: t }))} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="AC brand" value={v.ac_brand} onChangeText={set('ac_brand')} /></View>
          <View style={{ flex: 1 }}><Field label="Tonnage" value={v.ac_tonnage} onChangeText={set('ac_tonnage')} keyboardType="decimal-pad" /></View>
        </View>
        <Segmented value={v.ac_type} onChange={set('ac_type')} options={['Split', 'Window', 'Cassette', 'Tower'].map((t) => ({ key: t, label: t }))} />
        <Field label="Notes for the technician" value={v.notes} onChangeText={set('notes')} multiline />
      </Card>
      <Card pad={18}>
        <T v="label">When and who</T>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Field label="Date" value={v.date} onChangeText={set('date')} placeholder="YYYY-MM-DD" error={errors.date} /></View>
          <View style={{ flex: 1 }}><Field label="Time" value={v.time} onChangeText={set('time')} placeholder="HH:MM" error={errors.time} /></View>
        </View>
        <TechPicker techs={techs.data ?? []} value={v.technician_id} onChange={set('technician_id')} error={errors.technician_id} />
      </Card>
      <Card pad={18}>
        <T v="label">Photo proof</T>
        <Toggle label="Photos required on arrival" value={v.photos_required_reached} onChange={set('photos_required_reached')} />
        <Toggle label="Photos required when completed" value={v.photos_required_complete} onChange={set('photos_required_complete')} />
      </Card>
      {error ? <ErrorBox message={error} onRetry={save} /> : null}
    </Screen>
  );
}
