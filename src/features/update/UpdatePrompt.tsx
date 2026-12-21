import { useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import * as Application from 'expo-application';
import { useQuery } from '@tanstack/react-query';
import { latestVersion } from '@/api/versions';
import { colors, fonts } from '@/theme/tokens';
import { Sheet } from '@/ui/Sheet';
import { Button } from '@/ui/Button';
import { T } from '@/ui/Text';
import { Icon } from '@/ui/Icon';
import { needsUpdate } from './needsUpdate';

/** Android: when a newer build is published, offers to download it. Android then asks once to install it. */
export function UpdatePrompt() {
  const [later, setLater] = useState(false);
  const current = Platform.OS === 'android' ? Application.nativeBuildVersion : null;
  const q = useQuery({ queryKey: ['app-version'], queryFn: latestVersion, enabled: !!current, staleTime: 30 * 60_000, refetchInterval: 6 * 60 * 60_000 });
  const v = q.data;
  if (!v || later || !needsUpdate(current, v)) return null;
  const mb = v.size_bytes ? ` · ${(v.size_bytes / 1048576).toFixed(0)} MB` : '';
  return (
    <Sheet visible onClose={() => setLater(true)} title="Update available"
      footer={<>
        <Button title="Update now" icon="download" onPress={() => Linking.openURL(v.apk_url)} testID="update-now" />
        <Button title="Later" kind="ghost" onPress={() => setLater(true)} />
      </>}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center' }}><Icon name="download" size={24} /></View>
        <View style={{ flex: 1 }}>
          <T style={{ fontFamily: fonts.heading, fontSize: 20 }}>Fixermax {v.version_name}</T>
          <T v="small">You have {Application.nativeApplicationVersion ?? 'an older version'}{mb}</T>
        </View>
      </View>
      {v.notes ? <T>{v.notes}</T> : null}
      <T v="small">Tap Update now. When the download finishes, open it and tap Install. Your login and data stay as they are.</T>
    </Sheet>
  );
}
