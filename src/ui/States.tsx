import { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import { colors, radius } from '@/theme/tokens';
import { Icon, type IconName } from './Icon';
import { T } from './Text';
import { Button } from './Button';

export function Skeleton({ h = 88, r = radius.lg }: { h?: number; r?: number }) {
  const o = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(o, { toValue: 1, duration: 650, useNativeDriver: true }),
      Animated.timing(o, { toValue: 0.5, duration: 650, useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [o]);
  return <Animated.View style={{ height: h, borderRadius: r, backgroundColor: '#E8E8E5', opacity: o }} />;
}

export function Empty({ icon, title, text, action }: { icon: IconName; title: string; text?: string; action?: { title: string; onPress: () => void } }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 24, gap: 10 }}>
      <View style={{ width: 64, height: 64, borderRadius: 999, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={28} color={colors.grey} />
      </View>
      <T v="heading" style={{ textAlign: 'center' }}>{title}</T>
      {text ? <T v="muted" style={{ textAlign: 'center' }}>{text}</T> : null}
      {action ? <Button title={action.title} onPress={action.onPress} size="md" kind="dark" style={{ marginTop: 8 }} /> : null}
    </View>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={{ backgroundColor: colors.dangerBg, borderRadius: radius.md, padding: 14, gap: 10 }} accessibilityRole="alert">
      <T style={{ color: colors.danger }}>{message}</T>
      {onRetry ? <Button title="Retry" icon="refresh" onPress={onRetry} kind="secondary" size="md" /> : null}
    </View>
  );
}

export function Notice({ icon, text, tone = 'warn' }: { icon: IconName; text: string; tone?: 'warn' | 'ok' | 'info' }) {
  const t = { warn: [colors.warnBg, colors.warnText], ok: [colors.successBg, colors.success], info: [colors.infoBg, colors.infoText] }[tone];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: t[0], borderRadius: radius.md, padding: 12 }}>
      <Icon name={icon} size={18} color={t[1]} />
      <T v="small" style={{ color: t[1], flex: 1 }}>{text}</T>
    </View>
  );
}
