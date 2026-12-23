import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { updateExpense } from '@/api/expenses';
import { toAppError } from '@/api/errors';
import type { Expense, ExpenseCategory, PaymentMode } from '@/api/types';
import { rupeesToPaise } from '@/domain/money';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { Field } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';
import { T } from '@/ui/Text';
import { useToast } from '@/ui/Toast';
import { CATEGORY, PAID_BY } from './AddExpenseSheet';

/** Office: fix the amount, type, how it was paid, shop or note of an expense. */
export function EditExpenseSheet({ e, onClose }: { e: Expense | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ category: 'petrol' as ExpenseCategory, amount: '', paid: 'cash' as PaymentMode, vendor: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (e) { setF({ category: e.category, amount: String(e.amount_paise / 100), paid: e.paid_by, vendor: e.vendor ?? '', note: e.note ?? '' }); setError(null); } }, [e]);
  if (!e) return null;
  const save = async () => {
    const amt = rupeesToPaise(f.amount);
    if (!amt) { setError('Enter the amount'); return; }
    setBusy(true);
    try {
      await updateExpense(e.id, { category: f.category, amount_paise: amt, paid_by: f.paid, vendor: f.vendor.trim() || null, note: f.note.trim() || null });
      await qc.invalidateQueries({ queryKey: ['expenses'] });
      toast('Expense updated', 'ok');
      onClose();
    } catch (err) {
      setError(toAppError(err).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible onClose={onClose} title="Edit expense" footer={<Button title="Save changes" icon="check" onPress={save} loading={busy} testID="save-expense-edit" />}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {(Object.keys(CATEGORY) as ExpenseCategory[]).map((k) => <Chip key={k} label={CATEGORY[k].label} on={f.category === k} onPress={() => setF({ ...f, category: k })} />)}
      </View>
      <Field label="Amount (₹)" value={f.amount} onChangeText={(v) => setF({ ...f, amount: v })} keyboardType="decimal-pad" testID="expense-amount" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {PAID_BY.map((p) => <Chip key={p.key} label={p.label} on={f.paid === p.key} onPress={() => setF({ ...f, paid: p.key })} />)}
      </View>
      <Field label="Shop / vendor" value={f.vendor} onChangeText={(v) => setF({ ...f, vendor: v })} />
      <Field label="Note" value={f.note} onChangeText={(v) => setF({ ...f, note: v })} multiline />
      {error ? <T style={{ color: '#B42318' }} accessibilityRole="alert">{error}</T> : null}
    </Sheet>
  );
}
