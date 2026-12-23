import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { istDate } from '@/lib/dates';
import { addDays, fmtPicked, monthGrid, monthLabel, shiftMonth } from '@/lib/calendar';
import { colors, fonts } from '@/theme/tokens';
import { T } from './Text';
import { Icon } from './Icon';
import { IconButton } from './Button';

const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

type Props = {
  label: string;
  value: string | null;            // 'YYYY-MM-DD' or null
  onChange: (day: string | null) => void;
  min?: string;                     // earliest allowed day
  max?: string;                     // latest allowed day
  quick?: { label: string; days: number }[];   // e.g. Tomorrow, Next week
  optional?: boolean;               // shows "Clear"
  testID?: string;
  today?: string;                   // defaults to today in India
};

/** Tap to open a month calendar and pick a day. No typing. */
export function DateField({ label, value, onChange, min, max, quick, optional, testID, today: todayProp }: Props) {
  const today = todayProp ?? istDate();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState((value ?? today).slice(0, 7));
  const ok = (d: string) => (!min || d >= min) && (!max || d <= max);
  const pick = (d: string) => { onChange(d); setOpen(false); };

  return (
    <View style={{ gap: 8 }}>
      <T v="bodyBold" style={{ fontSize: 14 }}>{label}</T>
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={`${label}: ${value ? fmtPicked(value, today) : 'not set'}. Opens calendar`}
        onPress={() => { setMonth((value ?? today).slice(0, 7)); setOpen(true); }}
        style={({ pressed }) => ({ minHeight: 54, borderRadius: 16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10,
          backgroundColor: pressed ? '#ECECE8' : colors.bg, borderWidth: 1.5, borderColor: colors.line })}>
        <Icon name="cal" size={20} />
        <T style={{ flex: 1, fontFamily: value ? fonts.bodyMedium : fonts.body, color: value ? colors.black : '#9A9A96', fontSize: 16 }}>
          {value ? fmtPicked(value, today) : 'Pick a date'}
        </T>
        {optional && value ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Clear ${label}`} hitSlop={10} onPress={() => onChange(null)}><Icon name="x" size={18} color={colors.grey} /></Pressable>
        ) : null}
      </Pressable>
      {quick?.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {quick.map((q) => {
            const d = addDays(today, q.days);
            const on = value === d;
            return (
              <Pressable key={q.label} accessibilityRole="button" disabled={!ok(d)} onPress={() => onChange(d)}
                style={{ height: 34, paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center', backgroundColor: on ? colors.black : colors.bg, opacity: ok(d) ? 1 : 0.4 }}>
                <T style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: on ? colors.white : colors.black }}>{q.label}</T>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable accessibilityLabel="Close calendar" onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: 'rgba(20,20,20,0.45)', justifyContent: 'center', padding: 18 }}>
          <Pressable onPress={() => undefined} style={{ backgroundColor: colors.white, borderRadius: 24, padding: 16, gap: 8, maxWidth: 420, width: '100%', alignSelf: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <IconButton icon="back" label="Previous month" onPress={() => setMonth(shiftMonth(month, -1))} bg={colors.bg} size={40} />
              <T v="heading">{monthLabel(month)}</T>
              <IconButton icon="chev" label="Next month" onPress={() => setMonth(shiftMonth(month, 1))} bg={colors.bg} size={40} />
            </View>
            <View style={{ flexDirection: 'row' }}>
              {WEEK.map((w, i) => <T key={i} v="small" style={{ flex: 1, textAlign: 'center', fontFamily: fonts.bodyBold }}>{w}</T>)}
            </View>
            {monthGrid(month).map((week, wi) => (
              <View key={wi} style={{ flexDirection: 'row' }}>
                {week.map((d, di) => {
                  if (!d) return <View key={di} style={{ flex: 1, height: 44 }} />;
                  const sel = d === value;
                  const allowed = ok(d);
                  return (
                    <Pressable key={d} disabled={!allowed} accessibilityRole="button" accessibilityState={{ selected: sel, disabled: !allowed }}
                      accessibilityLabel={fmtPicked(d, today)} onPress={() => pick(d)}
                      style={{ flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                      <View style={{ width: 38, height: 38, borderRadius: 999, alignItems: 'center', justifyContent: 'center',
                        backgroundColor: sel ? colors.yellow : 'transparent', borderWidth: d === today && !sel ? 1.5 : 0, borderColor: colors.black }}>
                        <T style={{ fontFamily: sel ? fonts.bodyBold : fonts.bodyMedium, fontSize: 15, color: allowed ? colors.black : '#C8C8C4' }}>{Number(d.slice(8))}</T>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ))}
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingTop: 4 }}>
              <Pressable accessibilityRole="button" disabled={!ok(today)} onPress={() => pick(today)} hitSlop={8}><T v="bodyBold">Today</T></Pressable>
              <Pressable accessibilityRole="button" onPress={() => setOpen(false)} hitSlop={8}><T v="bodyBold" style={{ color: colors.grey }}>Cancel</T></Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

/** Quick time slots for booking (India time). */
export const TIME_SLOTS = ['09:00', '10:00', '11:00', '12:00', '14:00', '15:00', '16:00', '17:00', '18:00'];
export const slotLabel = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return `${((h + 11) % 12) + 1}${m ? `:${String(m).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
};
