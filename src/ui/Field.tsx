import { useState } from 'react';
import { TextInput, View, type TextInputProps } from 'react-native';
import { colors, fonts, radius } from '@/theme/tokens';
import { T } from './Text';

export function Field({ label, error, multiline, style, ...p }: TextInputProps & { label: string; error?: string | null }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={{ gap: 8 }}>
      <T v="bodyBold" style={{ fontSize: 14 }}>{label}</T>
      <TextInput
        accessibilityLabel={label} placeholderTextColor="#9A9A96" multiline={multiline}
        onFocus={(e) => { setFocus(true); p.onFocus?.(e); }} onBlur={(e) => { setFocus(false); p.onBlur?.(e); }}
        {...p}
        style={[{
          minHeight: multiline ? 96 : 54, borderRadius: radius.md, borderWidth: 1.5,
          borderColor: error ? colors.danger : focus ? colors.black : colors.line, backgroundColor: focus ? colors.white : colors.bg,
          paddingHorizontal: 16, paddingVertical: multiline ? 12 : 0, fontFamily: fonts.body, fontSize: 16, color: colors.black,
          textAlignVertical: multiline ? 'top' : 'center',
        }, style]}
      />
      {error ? <T v="small" style={{ color: colors.danger }}>{error}</T> : null}
    </View>
  );
}
