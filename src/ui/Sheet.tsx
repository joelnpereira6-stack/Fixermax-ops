import { Modal, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius } from '@/theme/tokens';
import { IconButton } from './Button';
import { T } from './Text';

/** Bottom sheet on phones, centred dialog on wide screens. */
export function Sheet({ visible, onClose, title, children, footer }: { visible: boolean; onClose: () => void; title: string; children: React.ReactNode; footer?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const wide = width >= 700;
  return (
    <Modal visible={visible} transparent animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center' }}>
        <Pressable accessibilityLabel="Close" onPress={onClose} style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(20,20,20,0.45)' }} />
        <View accessibilityViewIsModal style={{ width: wide ? 520 : '100%', maxHeight: height * 0.85, backgroundColor: colors.white, borderRadius: radius.xl, borderBottomLeftRadius: wide ? radius.xl : 0, borderBottomRightRadius: wide ? radius.xl : 0, paddingBottom: wide ? 16 : insets.bottom + 12 }}>
          {!wide ? <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 999, backgroundColor: '#D6D6D2', marginTop: 10 }} /> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 }}>
            <T v="heading" style={{ flex: 1 }}>{title}</T>
            <IconButton icon="x" label="Close" onPress={onClose} bg={colors.bg} size={40} />
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12, gap: 12 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
          {footer ? <View style={{ paddingHorizontal: 20, paddingTop: 8, gap: 8 }}>{footer}</View> : null}
        </View>
      </View>
    </Modal>
  );
}
