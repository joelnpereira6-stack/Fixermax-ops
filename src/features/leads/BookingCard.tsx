import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { leadBookings, updateJobDetails, type Booking } from '@/api/edits';
import { listTechnicians } from '@/api/leads';
import { toAppError } from '@/api/errors';
import { STATUS_LABEL, type JobStatus } from '@/domain/jobs';
import { combineIST, splitIST } from '@/lib/calendar';
import { fmtDay, fmtTime } from '@/lib/dates';
import { colors } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Chip } from '@/ui/Chip';
import { DateField, slotLabel, TIME_SLOTS } from '@/ui/DateField';
import { Field } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';
import { T } from '@/ui/Text';
import { useToast } from '@/ui/Toast';

/** The job booked for this lead, with "Change booking" (date, time, technician, address) until the technician starts. */
export function BookingCard({ leadId, office }: { leadId: string; office: boolean }) {
  const q = useQuery({ queryKey: ['leads', 'bookings', leadId], queryFn: () => leadBookings(leadId) });
  const [edit, setEdit] = useState<Booking | null>(null);
  const list = q.data ?? [];
  if (!list.length) return null;
  return (
    <Card pad={18}>
      <T v="label">Booked jobs</T>
      {list.map((b) => {
        const canChange = (office && !['billed', 'cancelled'].includes(b.status)) || (b.current && ['assigned', 'accepted'].includes(b.status));
        return (
          <View key={b.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line, gap: 4 }}>
            <T v="bodyBold">Job #{b.job_no} · {STATUS_LABEL[b.status as JobStatus] ?? b.status}</T>
            <T v="small">{b.scheduled_at ? `${fmtDay(b.scheduled_at)}, ${fmtTime(b.scheduled_at)}` : 'No date yet'} · {b.technician_name ?? 'No technician yet'}</T>
            {b.address ? <T v="small">{b.address}</T> : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {canChange ? <Button title="Change booking" icon="cal" kind="secondary" size="md" onPress={() => setEdit(b)} testID={`change-booking-${b.job_no}`} /> : null}
              {office ? <Button title="Open job" icon="brief" kind="secondary" size="md" onPress={() => router.push(`/admin/jobs/${b.id}`)} /> : null}
            </View>
          </View>
        );
      })}
      {edit ? <ChangeBooking b={edit} onClose={() => setEdit(null)} /> : null}
    </Card>
  );
}

function ChangeBooking({ b, onClose }: { b: Booking; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const techs = useQuery({ queryKey: ['technicians'], queryFn: listTechnicians });
  const start = b.scheduled_at ? splitIST(b.scheduled_at) : null;
  const [day, setDay] = useState<string | null>(start?.day ?? null);
  const [time, setTime] = useState<string>(start?.time ?? '10:00');
  const [tech, setTech] = useState(b.technician_id ?? '');
  const [address, setAddress] = useState(b.address ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setError(null), [day, time, tech]);
  const save = async () => {
    setBusy(true);
    try {
      await updateJobDetails(b.id, { scheduled_at: day ? combineIST(day, time) : null, technician_id: tech || null, address: address.trim() || null });
      await qc.invalidateQueries({ queryKey: ['leads'] });
      await qc.invalidateQueries({ queryKey: ['jobs'] });
      toast('Booking changed. The technician sees the new details.', 'ok');
      onClose();
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };
  const slots = TIME_SLOTS.includes(time) ? TIME_SLOTS : [...TIME_SLOTS, time].sort();
  return (
    <Sheet visible onClose={onClose} title={`Change booking · Job #${b.job_no}`} footer={<Button title="Save booking" icon="check" onPress={save} loading={busy} testID="save-booking" />}>
      <DateField label="Job date" value={day} onChange={setDay} optional testID="booking-date" />
      <T v="bodyBold" style={{ fontSize: 14 }}>Time</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{slots.map((t) => <Chip key={t} label={slotLabel(t)} on={time === t} onPress={() => setTime(t)} />)}</View>
      <T v="bodyBold" style={{ fontSize: 14 }}>Technician</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label="Office decides" on={tech === ''} onPress={() => setTech('')} />
        {(techs.data ?? []).map((t) => <Chip key={t.id} label={t.full_name} on={tech === t.id} onPress={() => setTech(t.id)} />)}
      </View>
      <Field label="Address" value={address} onChangeText={setAddress} multiline />
      {error ? <T style={{ color: '#B42318' }} accessibilityRole="alert">{error}</T> : null}
      <T v="small">After the technician accepts, only the office can change the technician. Once they reach the site, ask the office.</T>
    </Sheet>
  );
}
