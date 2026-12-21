import { Image, Pressable, ScrollView, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { colors, radius } from '@/theme/tokens';
import { Icon } from './Icon';
import { T } from './Text';
import { useToast } from './Toast';

export type DraftPhoto = { uri: string; width: number; height: number; uploaded?: boolean };

export function PhotoPicker({ photos, onChange, required, existing = [], label = 'Photos' }: {
  photos: DraftPhoto[]; onChange: (p: DraftPhoto[]) => void; required?: boolean; existing?: string[]; label?: string;
}) {
  const toast = useToast();
  const add = async (from: 'camera' | 'library') => {
    try {
      if (from === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) { toast('Allow the camera for Fixermax in your phone settings', 'error'); return; }
      }
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9, allowsMultipleSelection: from === 'library', selectionLimit: 6 };
      const res = from === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
      if (res.canceled) return;
      onChange([...photos, ...res.assets.map((a) => ({ uri: a.uri, width: a.width, height: a.height }))]);
    } catch {
      toast('Could not open the camera. Try the gallery instead.', 'error');
    }
  };
  const total = photos.length + existing.length;
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <T v="label">{label}{total ? ` · ${total}` : ''}</T>
        {required ? <T v="small" style={{ color: colors.warnText, fontFamily: 'Inter_600SemiBold' }}>Required</T> : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {existing.map((u) => <Image key={u} source={{ uri: u }} style={{ width: 84, height: 84, borderRadius: radius.md, backgroundColor: colors.line }} accessibilityLabel="Saved photo" />)}
        {photos.map((p, i) => (
          <View key={p.uri + i}>
            <Image source={{ uri: p.uri }} style={{ width: 84, height: 84, borderRadius: radius.md, backgroundColor: colors.line }} accessibilityLabel="New photo" />
            {!p.uploaded ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Remove photo" onPress={() => onChange(photos.filter((_, j) => j !== i))}
                style={{ position: 'absolute', top: 4, right: 4, width: 26, height: 26, borderRadius: 999, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="x" size={14} color={colors.white} stroke={2.5} />
              </Pressable>
            ) : null}
          </View>
        ))}
        <Pressable accessibilityRole="button" accessibilityLabel="Take a photo" onPress={() => add('camera')}
          style={{ width: 84, height: 84, borderRadius: radius.md, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.lightGrey, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
          <Icon name="camera" size={24} color={colors.grey} /><T v="small">Camera</T>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Choose from gallery" onPress={() => add('library')}
          style={{ width: 84, height: 84, borderRadius: radius.md, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.lightGrey, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
          <Icon name="plus" size={24} color={colors.grey} /><T v="small">Gallery</T>
        </Pressable>
      </ScrollView>
    </View>
  );
}
