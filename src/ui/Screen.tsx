import { KeyboardAvoidingView, Platform, ScrollView, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@/theme/tokens';
import { IconButton } from './Button';
import { T } from './Text';
import { router } from 'expo-router';

/** Page frame: safe area, scrolling body, optional sticky footer action. Width-limited on desktop. */
export function Screen({ children, footer, title, back, right, bg = colors.bg, scroll = true, contentStyle, refreshControl }: {
  children: React.ReactNode; footer?: React.ReactNode; title?: string; back?: boolean; right?: React.ReactNode; bg?: string;
  scroll?: boolean; contentStyle?: ViewStyle; refreshControl?: React.ReactElement;
}) {
  const insets = useSafeAreaInsets();
  const header = title || back ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 }}>
      {back ? <IconButton icon="back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /> : null}
      {title ? <T v="bodyBold" style={{ flex: 1 }} numberOfLines={1}>{title}</T> : <View style={{ flex: 1 }} />}
      {right}
    </View>
  ) : null;
  const body = (
    <View style={[{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 16, width: '100%', maxWidth: 760, alignSelf: 'center' }, contentStyle]}>{children}</View>
  );
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: bg, paddingTop: insets.top }}>
      {header}
      {scroll ? <ScrollView keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>{body}</ScrollView> : <View style={{ flex: 1 }}>{body}</View>}
      {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 16) + 8, backgroundColor: bg, width: '100%', maxWidth: 760, alignSelf: 'center', gap: 8 }}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}
