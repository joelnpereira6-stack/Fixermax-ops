import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { colors } from '@/theme/tokens';
import { T } from './Text';

const ART = require('../../assets/splash-full.jpg');

/**
 * Full-screen splash: one designed image with the logo already in place, shown at once (no logo fade or jump).
 * The phone's own splash is plain black and is hidden only after this image has loaded.
 * A short yellow bar fills while the app gets ready.
 */
export function Splash({ onDone }: { onDone?: () => void }) {
  const bar = useRef(new Animated.Value(0)).current;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!ready) return;
    SplashScreen.hideAsync().catch(() => undefined);
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      if (reduce) { bar.setValue(1); onDone?.(); return; }
      Animated.timing(bar, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start(() => onDone?.());
    });
    return () => { cancelled = true; };
  }, [ready, bar, onDone]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.black }} accessibilityLabel="Fixermax is loading">
      <StatusBar style="light" />
      <Image source={ART} resizeMode="cover" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100%' }}
        onLoadEnd={() => setReady(true)} onError={() => setReady(true)} fadeDuration={0} />
      <View style={{ position: 'absolute', left: 0, right: 0, top: '56%', alignItems: 'center' }}>
        <View style={{ width: 64, height: 4, borderRadius: 999, backgroundColor: '#2A2A2A', overflow: 'hidden' }}>
          <Animated.View style={{ height: 4, borderRadius: 999, backgroundColor: colors.yellow, width: bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
        </View>
      </View>
      <T v="small" style={{ position: 'absolute', bottom: 40, left: 0, right: 0, textAlign: 'center', color: '#9A9A96' }}>Managed by Doopzy Technologies LTD</T>
    </View>
  );
}
