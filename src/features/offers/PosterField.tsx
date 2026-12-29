import { Image, Pressable, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { preparePoster } from '@/api/offers';
import { colors, radius } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { T } from '@/ui/Text';
import { useToast } from '@/ui/Toast';

/** One poster: pick from the gallery, see it, change or remove it. */
export function PosterField({ uri, onChange }: { uri: string | null; onChange: (uri: string | null) => void }) {
  const toast = useToast();
  const pick = async () => {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (res.canceled) return;
      onChange(await preparePoster(res.assets[0]));
    } catch {
      toast('Could not open that picture. Try another one.', 'error');
    }
  };
  return (
    <View style={{ gap: 8 }}>
      <T v="bodyBold" style={{ fontSize: 14 }}>Poster</T>
      {uri ? (
        <>
          <Image source={{ uri }} resizeMode="contain" accessibilityLabel="Poster" style={{ width: '100%', height: 220, borderRadius: radius.md, backgroundColor: colors.bg }} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Change" kind="secondary" size="md" onPress={pick} style={{ flex: 1 }} />
            <Button title="Remove" kind="secondary" size="md" onPress={() => onChange(null)} style={{ flex: 1 }} testID="poster-remove" />
          </View>
        </>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel="Attach a poster" onPress={pick} testID="poster-add"
          style={{ height: 84, borderRadius: radius.md, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.lightGrey, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
          <Icon name="plus" size={22} color={colors.grey} /><T v="small">Attach a poster from the gallery</T>
        </Pressable>
      )}
    </View>
  );
}
