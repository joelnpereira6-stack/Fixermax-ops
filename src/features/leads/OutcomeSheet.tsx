import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { convertLead, listTechnicians, recordCall, setLeadName } from '@/api/leads';
import { toAppError } from '@/api/errors';
import type { Lead } from '@/api/types';
import { CALL_TAGS, type LeadOutcome } from '@/domain/leads';
import { istDate } from '@/lib/dates';
import { addDays, combineIST } from '@/lib/calendar';
import { colors, fonts, radius } from '@/theme/tokens';
import { Sheet } from '@/ui/Sheet';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { T } from '@/ui/Text';
import { Icon, type IconName } from '@/ui/Icon';
import { ErrorBox } from '@/ui/States';
import { DateField, slotLabel, TIME_SLOTS } from '@/ui/DateField';

const OPTS: { key: LeadOutcome; label: string; sub: string; icon: IconName; fg: string; bg: string }[] = [
  { key: 'converted', label: 'Confirmed', sub: 'Book the job', icon: 'check', fg: colors.success, bg: colors.successBg },
  { key: 'rescheduled', label: 'Call later', sub: 'Pick a day', icon: 'cal', fg: '#1F4FD8', bg: '#E8EEFF' },
  { key: 'no_answer', label: 'Not picked', sub: 'Try tomorrow', icon: 'phone', fg: colors.danger, bg: colors.dangerBg },
  { key: 'closed', label: 'Not interested', sub: 'Close the lead', icon: 'x', fg: colors.grey, bg: '#EDEDEA' },
];

const isPlaceholder = (n: string) => !n.trim() || /^unknown$/i.test(n.trim());

/** After a call: one tap for how it went, any tags, the customer's name. "Confirmed" books the job straight to a technician.
 *  "Save & make bill" saves, then opens a bill for this customer. */
export function OutcomeSheet({ lead, visible, onClose, onSaved, today = new Date() }: {
  lead: Pick<Lead, 'id' | 'name'>; visible: boolean; onClose: () => void; onSaved: (o: { outcome: LeadOutcome; booked: boolean; bill?: boolean }) => void; today?: Date;
}) {
  const todayStr = istDate(today);
  const [pick, setPick] = useState<LeadOutcome | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [time, setTime] = useState<string>('10:00');
  const [tech, setTech] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [name, setName] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const techs = useQuery({ queryKey: ['technicians'], queryFn: listTechnicians, enabled: visible, staleTime: 5 * 60_000 });
  useEffect(() => { if (visible) { setPick(null); setDate(addDays(todayStr, 1)); setTime('10:00'); setTech(null); setNote(''); setName(isPlaceholder(lead.name) ? '' : lead.name); setTags([]); setError(null); } }, [visible, todayStr, lead.name]);

  const save = async (bill = false) => {
    setError(null);
    if (!pick) { setError('Choose how the call went'); return; }
    if (pick === 'rescheduled' && !date) { setError('Pick the day to call again'); return; }
    if (pick === 'converted' && !date) { setError('Pick the job date'); return; }
    setBusy(true);
    try {
      const follow = pick === 'rescheduled' ? date : pick === 'no_answer' ? addDays(todayStr, 1) : null;
      if (name.trim() && name.trim() !== lead.name) await setLeadName(lead.id, name.trim());
      await recordCall(lead.id, pick, note.trim() || null, follow, tags);
      let booked = false;
      if (pick === 'converted') {
        await convertLead(lead.id, tech, combineIST(date!, time));
        booked = true;
      }
      onSaved(bill ? { outcome: pick, booked, bill: true } : { outcome: pick, booked });
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const chip = (key: string, label: string, on: boolean, onPress: () => void) => (
    <Pressable key={key} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={onPress}
      style={{ height: 40, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: on ? colors.black : colors.bg }}>
      <T style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: on ? colors.white : colors.black }}>{label}</T>
    </Pressable>
  );

  return (
    <Sheet visible={visible} onClose={onClose} title={`Call with ${lead.name}`}
      footer={<View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="Save & bill" icon="receipt" kind="secondary" onPress={() => save(true)} disabled={busy} style={{ flex: 1 }} testID="save-bill" />
        <Button title={pick === 'converted' ? 'Book job' : 'Save'} icon="check" onPress={() => save(false)} loading={busy} style={{ flex: 1 }} testID="save-outcome" />
      </View>}>
      <Field label="Customer name" value={name} onChangeText={setName} placeholder="Ask and type the name" autoCapitalize="words" testID="lead-name" />
      <T v="muted">How did it go?</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {OPTS.map((o) => {
          const on = pick === o.key;
          return (
            <Pressable key={o.key} testID={`outcome-${o.key}`} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setPick(o.key)}
              style={{ flexBasis: '47%', flexGrow: 1, minHeight: 64, borderRadius: radius.md, backgroundColor: o.bg, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, borderWidth: 2.5, borderColor: on ? colors.black : 'transparent' }}>
              <Icon name={o.icon} size={20} color={o.fg} stroke={2.6} />
              <View style={{ flex: 1 }}>
                <T style={{ color: o.fg, fontFamily: fonts.bodyBold, fontSize: 15 }}>{o.label}</T>
                <T style={{ color: o.fg, fontSize: 12 }}>{o.sub}</T>
              </View>
            </Pressable>
          );
        })}
      </View>

      {pick === 'converted' ? (
        <>
          <DateField today={todayStr} label="Job date" value={date} onChange={setDate} min={todayStr} quick={[{ label: 'Today', days: 0 }, { label: 'Tomorrow', days: 1 }, { label: 'Day after', days: 2 }]} testID="job-date" />
          <T v="bodyBold" style={{ fontSize: 14 }}>Time</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{TIME_SLOTS.map((t) => chip(t, slotLabel(t), time === t, () => setTime(t)))}</View>
          <T v="bodyBold" style={{ fontSize: 14 }}>Technician</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {chip('none', 'Office decides', tech === null, () => setTech(null))}
            {(techs.data ?? []).map((t) => chip(t.id, t.full_name, tech === t.id, () => setTech(t.id)))}
          </View>
        </>
      ) : null}
      {pick === 'rescheduled' ? (
        <DateField today={todayStr} label="Call again on" value={date} onChange={setDate} min={todayStr} quick={[{ label: 'Tomorrow', days: 1 }, { label: 'In 3 days', days: 3 }, { label: 'Next week', days: 7 }]} testID="follow-date" />
      ) : null}
      {pick === 'no_answer' ? <T v="small">It moves to tomorrow's call-back list automatically.</T> : null}
      <T v="bodyBold" style={{ fontSize: 14 }}>Tags</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {CALL_TAGS.map((t) => chip(`tag-${t}`, t, tags.includes(t), () => setTags((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))))}
      </View>
      <Field label="Note (optional)" value={note} onChangeText={setNote} multiline placeholder={pick === 'converted' ? 'e.g. 2 AC service, gas check' : undefined} />
      {error ? <ErrorBox message={error} /> : null}
    </Sheet>
  );
}
