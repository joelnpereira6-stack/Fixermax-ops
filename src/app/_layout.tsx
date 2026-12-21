import { Stack } from 'expo-router';
import { useAppFonts } from '@/theme/useAppFonts';
import { colors } from '@/theme/tokens';
import { View } from 'react-native';
import { Logo } from '@/ui/Logo';

export default function RootLayout() {
  const ready = useAppFonts();
  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.black, alignItems: 'center', justifyContent: 'center' }}>
        <Logo variant="reverse" width={260} />
      </View>
    );
  }
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />;
}
