import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius } from '@/theme/tokens';
import { T } from './Text';

type Tone = 'ok' | 'error' | 'info';
const Ctx = createContext<(msg: string, tone?: Tone) => void>(() => undefined);
export const useToast = () => useContext(Ctx);

const HIDE_EASING = Easing.linear;

export function ToastHost({ children }: { children: React.ReactNode }) {
  const [msg, setMsg] = useState<{ text: string; tone: Tone } | null>(null);
  const y = useRef(new Animated.Value(-120)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; if (timer.current) clearTimeout(timer.current); }; }, []);
  const show = useCallback((text: string, tone: Tone = 'info') => {
    if (!alive.current) return;
    setMsg({ text, tone });
    if (timer.current) clearTimeout(timer.current);
    Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
    const hide = Animated.timing(y, { toValue: -120, duration: 220, easing: HIDE_EASING, useNativeDriver: true });
    timer.current = setTimeout(() => { if (alive.current) hide.start(); }, 3200);
  }, [y]);
  const bg = msg?.tone === 'error' ? colors.danger : msg?.tone === 'ok' ? colors.black : colors.black;
  return (
    <Ctx.Provider value={show}>
      {children}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', top: insets.top + 8, left: 16, right: 16, alignItems: 'center', transform: [{ translateY: y }] }}>
        {msg ? (
          <View accessibilityLiveRegion="polite" style={{ backgroundColor: bg, borderRadius: radius.md, paddingVertical: 12, paddingHorizontal: 16, maxWidth: 520, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
            {msg.tone === 'ok' ? <View style={{ width: 8, height: 8, borderRadius: 999, backgroundColor: colors.yellow }} /> : null}
            <T v="bodyBold" style={{ color: colors.white }}>{msg.text}</T>
          </View>
        ) : null}
      </Animated.View>
    </Ctx.Provider>
  );
}
