import { Pressable, View } from 'react-native';
import type { Profile } from '@/api/types';
import { colors, fonts } from '@/theme/tokens';
import { T } from '@/ui/Text';

export function TechPicker({ techs, value, onChange, error }: { techs: Profile[]; value: string; onChange: (id: string) => void; error?: string }) {
  return (
    <View style={{ gap: 8 }}>
      <T v="bodyBold" style={{ fontSize: 14 }}>Technician</T>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {techs.map((t) => {
          const on = t.id === value;
          return (
            <Pressable key={t.id} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(t.id)}
              style={{ height: 40, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: on ? colors.black : colors.white, borderWidth: 1.5, borderColor: on ? colors.black : colors.line }}>
              <T style={{ fontFamily: fonts.bodyMedium, color: on ? colors.white : colors.black }}>{t.full_name}</T>
            </Pressable>
          );
        })}
        {!techs.length ? <T v="small">No technicians yet. Add one in Users.</T> : null}
      </View>
      {error ? <T v="small" style={{ color: colors.danger }}>{error}</T> : null}
    </View>
  );
}
