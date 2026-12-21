import { View } from 'react-native';
import { useSession } from '@/session/SessionProvider';
import { ROLE_LABEL } from '@/domain/roles';
import { colors } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { router } from 'expo-router';
import { Logo } from '@/ui/Logo';

export function ProfileScreen({ children }: { children?: React.ReactNode }) {
  const { profile, signOut } = useSession();
  if (!profile) return null;
  return (
    <Screen>
      <T v="display" accessibilityRole="header">Profile</T>
      <Card pad={20}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 56, height: 56, borderRadius: 999, backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center' }}>
            <T v="title">{profile.full_name.slice(0, 1).toUpperCase()}</T>
          </View>
          <View style={{ flex: 1 }}>
            <T v="heading">{profile.full_name}</T>
            <T v="small">{ROLE_LABEL[profile.role]} · {profile.username}</T>
          </View>
        </View>
      </Card>
      {children}
      <Button title="Change password" icon="lock" kind="secondary" onPress={() => router.push('/change-password')} />
      <Button title="Sign out" icon="logout" kind="danger" onPress={signOut} />
      <View style={{ alignItems: 'center', gap: 8, marginTop: 24 }}>
        <Logo variant="primary" width={140} />
        <T v="small">Managed by Doopzy Technologies LTD · doopzy.com</T>
      </View>
    </Screen>
  );
}
