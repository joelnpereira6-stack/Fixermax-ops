import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { updateLead, type LeadPatch } from '@/api/edits';
import { toAppError } from '@/api/errors';
import type { Lead } from '@/api/types';
import { listStaff } from '@/api/users';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { DateField } from '@/ui/DateField';
import { Field } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';
import { T } from '@/ui/Text';
import { useToast } from '@/ui/Toast';

/** Fix anything on a lead: name, number, place, note, call-back date. The office can also change who owns it. */
export function EditLeadSheet({ lead, visible, onClose, office }: { lead: Lead; visible: boolean; onClose: () => void; office: boolean }) {
  const qc = useQueryClient();
  const toast = useToast();
  const callers = useQuery({ queryKey: ['staff', 'telecaller'], queryFn: () => listStaff('telecaller'), enabled: office && visible });
  const [f, setF] = useState({ name: '', phone: '', area: '', notes: '', follow: null as string | null, owner: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (visible) {
      setF({ name: /^unknown$/i.test(lead.name) ? '' : lead.name, phone: lead.phone, area: lead.area ?? '', notes: lead.notes ?? '', follow: lead.follow_up_on, owner: lead.telecaller_id ?? '' });
      setError(null);
    }
  }, [visible, lead]);
  const save = async () => {
    setError(null);
    const p: LeadPatch = {};
    if (f.name.trim() && f.name.trim() !== lead.name) p.name = f.name.trim();
    if (f.phone.replace(/\D/g, '').slice(-10) !== lead.phone) p.phone = f.phone;
    if (f.area.trim() !== (lead.area ?? '')) p.area = f.area.trim();
    if (f.notes.trim() !== (lead.notes ?? '')) p.notes = f.notes.trim();
    if (f.follow !== lead.follow_up_on) p.follow_up_on = f.follow;
    if (office && f.owner !== (lead.telecaller_id ?? '')) p.telecaller_id = f.owner || null;
    if (!Object.keys(p).length) { onClose(); return; }
    setBusy(true);
    try {
      await updateLead(lead.id, p);
      await qc.invalidateQueries({ queryKey: ['leads'] });
      await qc.invalidateQueries({ queryKey: ['customer'] });
      toast('Lead updated', 'ok');
      onClose();
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Edit lead" footer={<Button title="Save changes" icon="check" onPress={save} loading={busy} testID="save-edit-lead" />}>
      <Field label="Customer name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} autoCapitalize="words" testID="edit-lead-name" />
      <Field label="Phone number" value={f.phone} onChangeText={(v) => setF({ ...f, phone: v })} keyboardType="phone-pad" testID="edit-lead-phone" />
      <Field label="Location / place" value={f.area} onChangeText={(v) => setF({ ...f, area: v })} testID="edit-lead-area" />
      <Field label="Note" value={f.notes} onChangeText={(v) => setF({ ...f, notes: v })} multiline />
      <DateField label="Call back on" value={f.follow} onChange={(d) => setF({ ...f, follow: d })} optional testID="edit-lead-follow" />
      {office ? (
        <>
          <T v="bodyBold" style={{ fontSize: 14 }}>Telecaller (optional)</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <Chip label="Everyone (shared)" on={f.owner === ''} onPress={() => setF({ ...f, owner: '' })} />
            {(callers.data ?? []).map((c) => <Chip key={c.id} label={c.full_name} on={f.owner === c.id} onPress={() => setF({ ...f, owner: c.id })} />)}
          </View>
        </>
      ) : null}
      {error ? <T style={{ color: '#B42318' }} accessibilityRole="alert">{error}</T> : null}
    </Sheet>
  );
}
