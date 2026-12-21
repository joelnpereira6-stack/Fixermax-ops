import { useRef } from 'react';
import { ActivityIndicator, Animated, Pressable, Text, View, type ViewStyle } from 'react-native';
import { colors, fonts, radius } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';

type Kind = 'primary' | 'dark' | 'secondary' | 'ghost' | 'danger';
const KIND: Record<Kind, { bg: string; fg: string; border?: string }> = {
  primary: { bg: colors.yellow, fg: colors.black },
  dark: { bg: colors.black, fg: colors.white },
  secondary: { bg: colors.white, fg: colors.black, border: colors.line },
  ghost: { bg: 'transparent', fg: colors.black },
  danger: { bg: colors.dangerBg, fg: colors.danger },
};

export function Button({
  title, onPress, kind = 'primary', icon, loading = false, disabled = false, size = 'lg', style, testID,
}: {
  title: string; onPress: () => void | Promise<unknown>; kind?: Kind; icon?: IconName; loading?: boolean; disabled?: boolean;
  size?: 'lg' | 'md'; style?: ViewStyle; testID?: string;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const busy = useRef(false);
  const k = KIND[kind];
  const off = disabled || loading;
  const press = async () => {
    if (off || busy.current) return; // ignore double taps while working
    busy.current = true;
    try { await onPress(); } finally { busy.current = false; }
  };
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 0 }).start();
  return (
    <Animated.View style={[{ transform: [{ scale }] }, style]}>
      <Pressable
        testID={testID} accessibilityRole="button" accessibilityState={{ disabled: off, busy: loading }} accessibilityLabel={title}
        onPress={press} onPressIn={() => to(0.97)} onPressOut={() => to(1)} disabled={off}
        style={{
          height: size === 'lg' ? 56 : 46, borderRadius: radius.md + 2, backgroundColor: k.bg, borderWidth: k.border ? 1.5 : 0,
          borderColor: k.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 20,
          opacity: disabled && !loading ? 0.45 : 1,
        }}>
        {loading ? <ActivityIndicator color={k.fg} /> : icon ? <Icon name={icon} size={20} color={k.fg} /> : null}
        <Text style={{ color: k.fg, fontFamily: fonts.bodyBold, fontSize: size === 'lg' ? 16 : 15 }}>{title}</Text>
      </Pressable>
    </Animated.View>
  );
}

export function IconButton({ icon, label, onPress, bg = colors.white, color = colors.black, size = 44 }: { icon: IconName; label: string; onPress: () => void; bg?: string; color?: string; size?: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: 999, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <View><Icon name={icon} size={Math.round(size / 2)} color={color} /></View>
    </Pressable>
  );
}
