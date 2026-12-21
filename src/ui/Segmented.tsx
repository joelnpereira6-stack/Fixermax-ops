import { Pressable, View } from 'react-native';
import { colors, fonts } from '@/theme/tokens';
import { T } from './Text';

export function Segmented<K extends string>({ value, options, onChange }: { value: K; options: { key: K; label: string }[]; onChange: (k: K) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(o.key)}
            style={{ height: 36, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: on ? colors.black : colors.white }}>
            <T style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: on ? colors.white : colors.black }}>{o.label}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

