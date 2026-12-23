import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { formatINR } from '@/domain/money';
import { colors, fonts } from '@/theme/tokens';
import { T } from '@/ui/Text';

export type Bar = { key: string; label: string; full: string; billed: number; collected: number; bills: number };

/** Bars for billed (dark) with the collected part in yellow. Tap a bar to see its numbers. */
export function BarChart({ bars, height = 170 }: { bars: Bar[]; height?: number }) {
  const [pick, setPick] = useState<string | null>(null);
  const max = Math.max(1, ...bars.map((b) => b.billed));
  const every = bars.length > 20 ? 5 : bars.length > 12 ? 2 : 1;
  const sel = bars.find((b) => b.key === pick) ?? null;
  const total = bars.reduce((s, b) => s + b.billed, 0);
  return (
    <View style={{ gap: 8 }}>
      <View style={{ minHeight: 40, justifyContent: 'center' }}>
        {sel ? (
          <T testID="bar-detail"><T v="bodyBold">{sel.full}</T> · billed {formatINR(sel.billed)} · collected {formatINR(sel.collected)} · {sel.bills} bill{sel.bills === 1 ? '' : 's'}</T>
        ) : <T v="small">Tap a bar to see the numbers. Total {formatINR(total)}.</T>}
      </View>
      <View style={{ height, flexDirection: 'row', alignItems: 'flex-end', gap: bars.length > 20 ? 2 : 6 }} accessibilityLabel={`Chart of ${bars.length} bars, total ${formatINR(total)}`}>
        {bars.map((b) => {
          const h = b.billed ? Math.max(3, (b.billed / max) * (height - 4)) : 2;
          const c = b.billed ? (Math.min(b.collected, b.billed) / b.billed) * h : 0;
          const on = pick === b.key;
          return (
            <Pressable key={b.key} accessibilityRole="button" accessibilityLabel={`${b.full}: billed ${formatINR(b.billed)}, collected ${formatINR(b.collected)}`}
              onPress={() => setPick(on ? null : b.key)} style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }} testID={`bar-${b.key}`}>
              <View style={{ height: h, borderTopLeftRadius: 4, borderTopRightRadius: 4, overflow: 'hidden', backgroundColor: b.billed ? (on ? '#3D3D3A' : colors.black) : colors.line, justifyContent: 'flex-end' }}>
                <View style={{ height: c, backgroundColor: colors.yellow }} />
              </View>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: bars.length > 20 ? 2 : 6 }}>
        {bars.map((b, i) => (
          <View key={b.key} style={{ flex: 1, alignItems: 'center' }}>
            {i % every === 0 ? <T style={{ fontSize: 10, color: colors.grey, fontFamily: fonts.bodyMedium }} numberOfLines={1}>{b.label}</T> : null}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: colors.black }} /><T v="small">Billed</T></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: colors.yellow }} /><T v="small">Collected</T></View>
      </View>
    </View>
  );
}
