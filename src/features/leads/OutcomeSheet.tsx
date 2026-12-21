import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { recordCall } from '@/api/leads';
import { toAppError } from '@/api/errors';
import type { Lead } from '@/api/types';
import type { LeadOutcome } from '@/domain/leads';
import { istDate } from '@/lib/dates';
import { colors, fonts, radius } from '@/theme/tokens';
import { Sheet } from '@/ui/Sheet';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { T } from '@/ui/Text';
import { ErrorBox } from '@/ui/States';

const OPTS: { key: LeadOutcome; label: string; fg: string; bg: string }[] = [
  { key: 'converted', label: 'Converted', fg: colors.success, bg: colors.successBg },
  { key: 'rescheduled', label: 'Reschedule', fg: colors.warnText, bg: colors.warnBg },
  { key: 'no_answer', label: 'No answer', fg: colors.grey, bg: '#EDEDEA' },
  { key: 'closed', label: 'Closed', fg: colors.danger, bg: colors.dangerBg },
];
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

export function OutcomeSheet({ lead, visible, onClose, onSaved, today = new Date() }: { lead: Pick<Lead, 'id' | 'name'>; visible: boolean; onClose: () => void; onSaved: () => void; today?: Date }) {
  const [pick, setPick] = useState<LeadOutcome | null>(null);
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (visible) { setPick(null); setDate(istDate(new Date(today.getTime() + 86400000))); setNote(''); setError(null); } }, [visible, today]);

  const save = async () => {
    setError(null);
    if (!pick) { setError('Choose how the call went'); return; }
    let follow: string | null = null;
    try {
      if (pick === 'rescheduled') {
        if (!isDate(date)) throw new Error('Pick a date for the follow-up call (YYYY-MM-DD)');
        follow = date;
      } else if (pick === 'no_answer') {
        follow = istDate(new Date(today.getTime() + 86400000)); // same rule as the database: tomorrow, India time
      }
    } catch (e) {
      setError((e as Error).message); return;
    }
    setBusy(true);
    try {
      await recordCall(lead.id, pick, note.trim() || null, follow);
      onSaved();
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };
  const quick = (days: number, label: string) => (
    <Pressable key={label} accessibilityRole="button" onPress={() => setDate(istDate(new Date(today.getTime() + days * 86400000)))}
      style={{ height: 34, paddingHorizontal: 12, borderRadius: 999, backgroundColor: colors.bg, justifyContent: 'center' }}>
      <T v="small" style={{ color: colors.black, fontFamily: fonts.bodyBold }}>{label}</T>
    </Pressable>
  );

  return (
    <Sheet visible={visible} onClose={onClose} title={`Called ${lead.name}`} footer={<Button title="Save" onPress={save} loading={busy} testID="save-outcome" />}>
      <T v="muted">How did it go?</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {OPTS.map((o) => {
          const on = pick === o.key;
          return (
            <Pressable key={o.key} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setPick(o.key)}
              style={{ flexBasis: '47%', flexGrow: 1, height: 56, borderRadius: radius.md, backgroundColor: o.bg, alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: on ? colors.black : 'transparent' }}>
              <T style={{ color: o.fg, fontFamily: fonts.bodyBold, fontSize: 15 }}>{o.label}</T>
            </Pressable>
          );
        })}
      </View>
      {pick === 'rescheduled' ? (
        <>
          <View style={{ flexDirection: 'row', gap: 8 }}>{quick(1, 'Tomorrow')}{quick(3, 'In 3 days')}{quick(7, 'Next week')}</View>
          <Field label="Call again on (YYYY-MM-DD)" value={date} onChangeText={setDate} />
        </>
      ) : null}
      {pick === 'no_answer' ? <T v="small">It moves to tomorrow's list automatically.</T> : null}
      <Field label="Note (optional)" value={note} onChangeText={setNote} multiline />
      {error ? <ErrorBox message={error} /> : null}
    </Sheet>
  );
}
