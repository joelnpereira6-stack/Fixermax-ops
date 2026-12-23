import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { addExpense } from '@/api/expenses';
import { toAppError } from '@/api/errors';
import type { ExpenseCategory, PaymentMode } from '@/api/types';
import { rupeesToPaise } from '@/domain/money';
import { newId } from '@/lib/id';
import { istDate } from '@/lib/dates';
import { colors, fonts } from '@/theme/tokens';
import { Sheet } from '@/ui/Sheet';
import { Field } from '@/ui/Field';
import { Button } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { ErrorBox } from '@/ui/States';
import { PhotoPicker, type DraftPhoto } from '@/ui/PhotoPicker';
import { useToast } from '@/ui/Toast';
import { uploadPending } from '@/features/tech/uploadPending';
import { DateField } from '@/ui/DateField';

export const CATEGORY: Record<ExpenseCategory, { label: string; icon: IconName }> = {
  petrol: { label: 'Petrol', icon: 'fuel' },
  purchase: { label: 'Purchase', icon: 'cart' },
  other: { label: 'Other', icon: 'wallet' },
};
export const PAID_BY: { key: PaymentMode; label: string }[] = [
  { key: 'cash', label: 'Cash' }, { key: 'upi', label: 'UPI' }, { key: 'card', label: 'Card' }, { key: 'bank', label: 'Bank' },
];

type Mode = { kind: 'mine'; userId: string } | { kind: 'company' };
type Draft = { category: ExpenseCategory; amount: string; paidBy: PaymentMode; vendor: string; note: string; day: string; photos: DraftPhoto[]; key: string };
const fresh = (): Draft => ({ category: 'petrol', amount: '', paidBy: 'cash', vendor: '', note: '', day: istDate(), photos: [], key: newId() });

export function AddExpenseSheet({ visible, onClose, mode }: { visible: boolean; onClose: () => void; mode: Mode }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [d, setD] = useState<Draft>(fresh);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const company = mode.kind === 'company';

  const save = async () => {
    setError(null);
    const amount = rupeesToPaise(d.amount);
    if (!amount) { setError('Enter the amount'); return; }
    if (company && !/^\d{4}-\d{2}-\d{2}$/.test(d.day)) { setError('Date: YYYY-MM-DD'); return; }
    setBusy(true);
    try {
      const e = await addExpense({
        category: d.category, amount_paise: amount, paid_by: d.paidBy, vendor: d.vendor.trim() || null, note: d.note.trim() || null,
        client_key: d.key, user_id: company ? null : mode.userId, company, ...(company ? { day: d.day } : {}),
      });
      await uploadPending(d.photos, { table: 'expenses', id: e.id, step: 'bill' }, (p) => setD((x) => ({ ...x, photos: p })));
      await qc.invalidateQueries({ queryKey: ['expenses'] });
      await qc.invalidateQueries({ queryKey: ['day'] });
      toast(company ? 'Company purchase saved' : 'Expense saved', 'ok');
      setD(fresh());
      onClose();
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={company ? 'Company purchase' : 'Add expense'}
      footer={<Button title="Save" icon="check" onPress={save} loading={busy} testID="save-expense" />}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {(Object.keys(CATEGORY) as ExpenseCategory[]).map((c) => {
          const on = d.category === c;
          return (
            <Pressable key={c} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setD((x) => ({ ...x, category: c }))}
              style={{ flex: 1, alignItems: 'center', gap: 6, paddingVertical: 12, borderRadius: 16, backgroundColor: on ? colors.black : colors.bg }}>
              <Icon name={CATEGORY[c].icon} size={22} color={on ? colors.yellow : colors.black} />
              <T style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: on ? colors.white : colors.black }}>{CATEGORY[c].label}</T>
            </Pressable>
          );
        })}
      </View>
      <Field label="Amount (₹)" value={d.amount} onChangeText={(t) => setD((x) => ({ ...x, amount: t }))} keyboardType="decimal-pad" placeholder="e.g. 350" />
      <View style={{ gap: 8 }}>
        <T v="bodyBold" style={{ fontSize: 14 }}>Paid by</T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {PAID_BY.map((p) => {
            const on = d.paidBy === p.key;
            return (
              <Pressable key={p.key} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setD((x) => ({ ...x, paidBy: p.key }))}
                style={{ flex: 1, height: 40, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.yellow : colors.bg }}>
                <T style={{ fontFamily: fonts.bodyBold, fontSize: 13 }}>{p.label}</T>
              </Pressable>
            );
          })}
        </View>
      </View>
      <Field label={d.category === 'petrol' ? 'Pump / shop (optional)' : 'Shop / vendor (optional)'} value={d.vendor} onChangeText={(t) => setD((x) => ({ ...x, vendor: t }))} />
      <Field label="Note (optional)" value={d.note} onChangeText={(t) => setD((x) => ({ ...x, note: t }))}
        placeholder={d.category === 'purchase' ? 'e.g. 4 m copper pipe, capacitor' : d.category === 'petrol' ? 'e.g. 3 L for bike' : 'What was it for?'} />
      {company ? <DateField label="Date" value={d.day} onChange={(t) => setD((x) => ({ ...x, day: t ?? istDate() }))} max={istDate()} /> : null}
      <PhotoPicker label="Bill photo" photos={d.photos} onChange={(p) => setD((x) => ({ ...x, photos: p }))} />
      {error ? <ErrorBox message={error} /> : null}
    </Sheet>
  );
}
