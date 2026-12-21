import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useSession } from '@/session/SessionProvider';
import { adminMoreNav, adminNav } from '@/features/adminNav';
import { colors } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Icon } from '@/ui/Icon';
import { Button } from '@/ui/Button';

export default function More() {
  const { profile, signOut } = useSession();
  if (!profile) return null;
  const items = adminMoreNav(adminNav(profile));
  return (
    <Screen>
      <T v="display" accessibilityRole="header">More</T>
      <Card pad={6} style={{ gap: 0 }}>
        {items.map((n) => (
          <Pressable key={n.href} accessibilityRole="button" onPress={() => router.push(n.href as never)}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: 14, backgroundColor: pressed ? colors.bg : 'transparent' })}>
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}><Icon name={n.icon} size={20} /></View>
            <T v="bodyBold" style={{ flex: 1 }}>{n.label}</T>
            <Icon name="chev" size={18} color={colors.grey} />
          </Pressable>
        ))}
      </Card>
      <Button title="Change password" icon="lock" kind="secondary" onPress={() => router.push('/change-password')} />
      <Button title="Sign out" icon="logout" kind="danger" onPress={signOut} />
    </Screen>
  );
}
