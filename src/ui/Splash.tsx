import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import { colors } from '@/theme/tokens';
import { Logo } from './Logo';
import { T } from './Text';

/** Black screen, badge fades and settles in, yellow bar sweeps under it. ~0.9s; instant with Reduce Motion. */
export function Splash({ onDone }: { onDone?: () => void }) {
  const fade = useRef(new Animated.Value(0)).current;
  const bar = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      if (reduce) { fade.setValue(1); bar.setValue(1); onDone?.(); return; }
      Animated.sequence([
        Animated.timing(fade, { toValue: 1, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(bar, { toValue: 1, duration: 450, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }),
      ]).start(() => onDone?.());
    });
    return () => { cancelled = true; };
  }, [fade, bar, onDone]);
  const scale = fade.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] });
  return (
    <View style={{ flex: 1, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Fixermax is loading">
      <Animated.View style={{ opacity: fade, transform: [{ scale }] }}>
        <Logo variant="reverse" width={260} />
      </Animated.View>
      <View style={{ marginTop: 24, width: 56, height: 4, borderRadius: 999, backgroundColor: '#2A2A2A', overflow: 'hidden' }}>
        <Animated.View style={{ height: 4, borderRadius: 999, backgroundColor: colors.yellow, width: bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
      </View>
      <T v="small" style={{ position: 'absolute', bottom: 40, color: '#9A9A96' }}>Managed by Doopzy Technologies LTD</T>
    </View>
  );
}
