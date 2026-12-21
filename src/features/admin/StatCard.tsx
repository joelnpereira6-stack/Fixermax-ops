import { View } from 'react-native';
import { colors, fonts, radius } from '@/theme/tokens';
import { T } from '@/ui/Text';

export function StatCard({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <View style={{ flexGrow: 1, flexBasis: 160, backgroundColor: accent ? colors.yellow : colors.white, borderRadius: radius.lg, padding: 18, gap: 4 }}>
      <T v="small" style={{ color: accent ? colors.black : colors.grey, fontFamily: fonts.bodyMedium }}>{label}</T>
      <T style={{ fontFamily: fonts.heading, fontSize: 30, lineHeight: 34 }}>{value}</T>
      {sub ? <T v="small" style={{ color: accent ? colors.black : colors.grey }}>{sub}</T> : null}
    </View>
  );
}
