import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { officeCheckIn, officeCheckOut } from '@/api/edits';
import { toAppError } from '@/api/errors';
import type { Attendance } from '@/api/types';
import { rupeesToPaise } from '@/domain/money';
import { combineIST, splitIST } from '@/lib/calendar';
import { istDate } from '@/lib/dates';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { slotLabel } from '@/ui/DateField';
import { Field } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';
import { T } from '@/ui/Text';
import { useToast } from '@/ui/Toast';

const IN_TIMES = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00'];
const OUT_TIMES = ['17:00', '18:00', '18:30', '19:00', '19:30', '20:00', '21:00'];
const nowHM = () => splitIST(new Date().toISOString()).time;
const validHM = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

/** Admin or a Team manager: check someone in or out who forgot. They get a "You missed check-in/out" popup. */
export function OfficeAttendance({ userId, name, day, a }: { userId: string; name: string; day: string; a: Attendance | null }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [mode, setMode] = useState<null | 'in' | 'out'>(null);
  const [time, setTime] = useState('09:30');
  const [cash, setCash] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = istDate();
  useEffect(() => { if (mode) { setTime(day === today ? nowHM() : mode === 'in' ? '09:30' : '19:00'); setCash(''); setError(null); } }, [mode, day, today]);
  if (day > today) return null;
  if (a?.check_out_at) return null; // done for the day (Re-open is next to this)
  const save = async () => {
    setError(null);
    if (!validHM(time)) { setError('Type the time like 09:30'); return; }
    const at = combineIST(day, time);
    if (new Date(at).getTime() > Date.now() + 5 * 60000) { setError('That time has not come yet'); return; }
    setBusy(true);
    try {
      if (mode === 'in') await officeCheckIn(userId, day, at);
      else if (a) await officeCheckOut(a.id, at, cash.trim() ? rupeesToPaise(cash) : null);
      await Promise.all(['attendance', 'day', 'team'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
      toast(mode === 'in' ? `${name} checked in. They will see a "missed check-in" message.` : `${name} checked out. They will see a "missed check-out" message.`, 'ok');
      setMode(null);
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };
  const times = mode === 'in' ? IN_TIMES : OUT_TIMES;
  return (
    <>
      {!a ? <Button title="Check in for them" icon="check" kind="secondary" size="md" onPress={() => setMode('in')} testID="office-check-in" />
        : <Button title="Check out for them" icon="logout" kind="secondary" size="md" onPress={() => setMode('out')} testID="office-check-out" />}
      <Sheet visible={mode !== null} onClose={() => setMode(null)} title={mode === 'in' ? `Check in ${name}` : `Check out ${name}`}
        footer={<Button title={mode === 'in' ? 'Check in' : 'Check out'} icon="check" onPress={save} loading={busy} testID="save-office-attendance" />}>
        <T v="muted">{mode === 'in' ? 'Use this when they forgot to check in.' : 'Use this when they forgot to check out.'} It shows as done by you, and {name} gets a message.</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {day === today ? <Chip label="Now" on={time === nowHM()} onPress={() => setTime(nowHM())} /> : null}
          {times.map((t) => <Chip key={t} label={slotLabel(t)} on={time === t} onPress={() => setTime(t)} />)}
        </View>
        <Field label="Time (24-hour, e.g. 09:30)" value={time} onChangeText={setTime} keyboardType="numbers-and-punctuation" testID="office-time" />
        {mode === 'out' ? <Field label="Cash in hand (₹, optional)" value={cash} onChangeText={setCash} keyboardType="decimal-pad" /> : null}
        {error ? <T style={{ color: '#B42318' }} accessibilityRole="alert">{error}</T> : null}
      </Sheet>
    </>
  );
}
