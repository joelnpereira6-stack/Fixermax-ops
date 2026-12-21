import { Screen } from '@/ui/Screen';
import { Empty } from '@/ui/States';
import { router } from 'expo-router';

export function NoAccess() {
  return (
    <Screen>
      <Empty icon="lock" title="No access" text="The main admin hasn't given you this section. Ask them to switch it on." action={{ title: 'Go to dashboard', onPress: () => router.replace('/admin') }} />
    </Screen>
  );
}
