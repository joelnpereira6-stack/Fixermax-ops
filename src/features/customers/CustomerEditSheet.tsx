import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { updateCustomer, type CustomerFields } from '@/api/customers';
import { toAppError } from '@/api/errors';
import type { Customer } from '@/api/types';
import { rupeesToPaise } from '@/domain/money';
import { Sheet } from '@/ui/Sheet';
import { Field } from '@/ui/Field';
import { Button } from '@/ui/Button';
import { T } from '@/ui/Text';
import { ErrorBox } from '@/ui/States';
import { useToast } from '@/ui/Toast';
import { DateField } from '@/ui/DateField';
import { istDate } from '@/lib/dates';
import { changeCustomerPhone } from '@/api/edits';
import { useMe } from '@/session/SessionProvider';

type Form = Record<'name' | 'alt_phone' | 'email' | 'address' | 'area' | 'map_url' | 'ac_units' | 'first_service_on' | 'first_amount' | 'source' | 'notes', string>;

const fromCustomer = (c: Customer): Form => ({
  name: c.name ?? '', alt_phone: c.alt_phone ?? '', email: c.email ?? '', address: c.address ?? '', area: c.area ?? '', map_url: c.map_url ?? '',
  ac_units: c.ac_units ?? '', first_service_on: c.first_service_on ?? '',
  first_amount: c.first_service_amount_paise != null ? String(c.first_service_amount_paise / 100) : '', source: c.source ?? '', notes: c.notes ?? '',
});

/** Every field is optional: fill what you know after the call. */
export function CustomerEditSheet({ customer, visible, onClose }: { customer: Customer; visible: boolean; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState<Form>(() => fromCustomer(customer));
  const me = useMe();
  const office = me.role === 'main_admin' || me.role === 'manager';
  const [phone, setPhone] = useState(customer.phone ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (visible) { setF(fromCustomer(customer)); setPhone(customer.phone ?? ''); } }, [visible, customer]);
  const set = (k: keyof Form) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  const save = async () => {
    setError(null);
    if (f.email.trim() && !/^\S+@\S+\.\S+$/.test(f.email.trim())) { setError('That email does not look right'); return; }
    if (f.first_service_on.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(f.first_service_on.trim())) { setError('First service date: YYYY-MM-DD'); return; }
    const amount = f.first_amount.trim() ? rupeesToPaise(f.first_amount) : null;
    if (f.first_amount.trim() && amount === null) { setError('Enter the amount in rupees, e.g. 2500'); return; }
    const fields: CustomerFields = {
      name: f.name, alt_phone: f.alt_phone, email: f.email, address: f.address, area: f.area, map_url: f.map_url, ac_units: f.ac_units,
      first_service_on: f.first_service_on.trim() || null, first_service_amount_paise: amount, source: f.source, notes: f.notes,
    };
    setBusy(true);
    try {
      if (office && phone.replace(/\D/g, '').slice(-10) !== (customer.phone ?? '')) await changeCustomerPhone(customer.id, phone);
      await updateCustomer(customer.id, fields);
      await Promise.all([qc.invalidateQueries({ queryKey: ['customer'] }), qc.invalidateQueries({ queryKey: ['customers'] }), qc.invalidateQueries({ queryKey: ['leads'] })]);
      toast('Customer details saved', 'ok');
      onClose();
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Customer details" footer={<Button title="Save details" icon="check" onPress={save} loading={busy} testID="save-customer" />}>
      <T v="small">All fields are optional. Fill in whatever the customer tells you.</T>
      <Field label="Name" value={f.name} onChangeText={set('name')} />
      {office ? <Field label="Main phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" testID="customer-main-phone" /> : null}
      <Field label="Other phone" value={f.alt_phone} onChangeText={set('alt_phone')} keyboardType="phone-pad" />
      <Field label="Email" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" />
      <Field label="Address / house name" value={f.address} onChangeText={set('address')} multiline placeholder="House name, street, landmark" />
      <Field label="Area / place" value={f.area} onChangeText={set('area')} placeholder="e.g. Kazhakuttam" />
      <Field label="Google Maps link" value={f.map_url} onChangeText={set('map_url')} autoCapitalize="none" placeholder="Paste the location link the customer sends" />
      <Field label="AC details" value={f.ac_units} onChangeText={set('ac_units')} placeholder="e.g. 2 × 1.5 ton split (LG), 1 × 1 ton window" />
      <DateField label="First service date" value={f.first_service_on || null} onChange={(d) => set('first_service_on')(d ?? '')} optional max={istDate()} testID="first-service-date" />
      <Field label="First service amount (₹)" value={f.first_amount} onChangeText={set('first_amount')} keyboardType="decimal-pad" />
      <Field label="How they found us" value={f.source} onChangeText={set('source')} placeholder="e.g. Instagram, friend, JustDial" />
      <Field label="Notes" value={f.notes} onChangeText={set('notes')} multiline placeholder="e.g. Call after 5 pm, gate code 1234" />
      {error ? <ErrorBox message={error} /> : null}
    </Sheet>
  );
}
