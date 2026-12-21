import { View, type ViewProps } from 'react-native';
import { colors, radius } from '@/theme/tokens';

export function Card({ style, pad = 16, ...p }: ViewProps & { pad?: number }) {
  return <View {...p} style={[{ backgroundColor: colors.white, borderRadius: radius.lg, padding: pad, gap: 12 }, style]} />;
}
