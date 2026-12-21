import { Linking, Pressable, View } from 'react-native';
import { mapsLink } from '@/lib/location';
import type { JobEvent } from '@/api/types';
import type { JobStatus } from '@/domain/jobs';
import { colors } from '@/theme/tokens';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { fmtTime } from '@/lib/dates';

const STEPS: { status: JobStatus; label: string }[] = [
  { status: 'assigned', label: 'Assigned' },
  { status: 'accepted', label: 'Accepted' },
  { status: 'reached_site', label: 'Reached site' },
  { status: 'completed', label: 'Work completed' },
  { status: 'billed', label: 'Bill made' },
];

export function Stepper({ status, events, createdAt }: { status: JobStatus; events: JobEvent[]; createdAt: string }) {
  const at = (s: JobStatus) => (s === 'assigned' ? createdAt : events.find((e) => e.status === s)?.at);
  const cur = STEPS.findIndex((s) => s.status === status);
  return (
    <View style={{ gap: 12 }} accessibilityLabel="Job progress">
      {STEPS.map((s, i) => {
        const state = status === 'cancelled' ? 'next' : i <= cur ? 'done' : i === cur + 1 ? 'now' : 'next';
        const t = at(s.status);
        return (
          <View key={s.status} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {state === 'done' ? (
              <View style={{ width: 26, height: 26, borderRadius: 999, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={15} color={colors.yellow} stroke={3} /></View>
            ) : state === 'now' ? (
              <View style={{ width: 26, height: 26, borderRadius: 999, backgroundColor: colors.yellow, borderWidth: 3, borderColor: colors.black }} />
            ) : (
              <View style={{ width: 26, height: 26, borderRadius: 999, borderWidth: 2, borderColor: '#C9C9C5' }} />
            )}
            <T v={state === 'now' ? 'bodyBold' : 'body'} style={{ flex: 1, color: state === 'next' ? '#8A8A86' : colors.black }}>{s.label}</T>
            {state === 'done' && t ? <T v="small">{fmtTime(t)}</T> : null}
            {(() => {
              const e = events.find((x) => x.status === s.status);
              return state === 'done' && e?.lat != null && e?.lng != null ? (
                <Pressable accessibilityRole="link" accessibilityLabel={`Where ${s.label.toLowerCase()} was marked`} onPress={() => Linking.openURL(mapsLink(e.lat!, e.lng!))} hitSlop={8}>
                  <Icon name="pin" size={16} />
                </Pressable>
              ) : null;
            })()}
          </View>
        );
      })}
    </View>
  );
}
