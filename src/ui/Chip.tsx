import { Pressable } from 'react-native';
import { colors, fonts } from '@/theme/tokens';
import { T } from './Text';

/** A round choice button. Black when picked. */
export function Chip({ label, on, onPress, testID, multi }: { label: string; on: boolean; onPress: () => void; testID?: string; multi?: boolean }) {
  return (
    <Pressable accessibilityRole={multi ? 'checkbox' : 'radio'} accessibilityState={{ checked: on }} onPress={onPress} testID={testID}
      style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: on ? colors.black : colors.bg }}>
      <T style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: on ? colors.white : colors.black }}>{label}</T>
    </Pressable>
  );
}
