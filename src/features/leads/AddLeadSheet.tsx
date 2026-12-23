import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { addLead } from '@/api/edits';
import { toAppError } from '@/api/errors';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';
import { T } from '@/ui/Text';
import { useToast } from '@/ui/Toast';

/** A customer who calls the office or walks in. If the number is already an open lead, that lead opens instead. */
export function AddLeadSheet({ visible, onClose, onDone }: { visible: boolean; onClose: () => void; onDone: (id: string) => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ name: '', phone: '', area: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (visible) { setF({ name: '', phone: '', area: '', notes: '' }); setError(null); } }, [visible]);
  const save = async () => {
    setError(null);
    if (f.phone.replace(/\D/g, '').length < 10) { setError('Enter the 10-digit phone number'); return; }
    setBusy(true);
    try {
      const r = await addLead(f);
      await qc.invalidateQueries({ queryKey: ['leads'] });
      toast(r.existing ? 'This number is already a lead. Opening it.' : 'Lead added', r.existing ? 'info' : 'ok');
      onDone(r.id);
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="New lead" footer={<Button title="Add lead" icon="plus" onPress={save} loading={busy} testID="save-lead" />}>
      <T v="muted">For a customer who calls the office or walks in.</T>
      <Field label="Phone number" value={f.phone} onChangeText={(v) => setF({ ...f, phone: v })} keyboardType="phone-pad" testID="new-lead-phone" />
      <Field label="Customer name" value={f.name} onChangeText={(v) => setF({ ...f, name: v })} autoCapitalize="words" testID="new-lead-name" />
      <Field label="Location / place" value={f.area} onChangeText={(v) => setF({ ...f, area: v })} placeholder="e.g. Kazhakuttam" testID="new-lead-area" />
      <Field label="Note (optional)" value={f.notes} onChangeText={(v) => setF({ ...f, notes: v })} multiline placeholder="e.g. AC not cooling, wants a visit tomorrow" />
      {error ? <T style={{ color: '#B42318' }} accessibilityRole="alert">{error}</T> : null}
    </Sheet>
  );
}
