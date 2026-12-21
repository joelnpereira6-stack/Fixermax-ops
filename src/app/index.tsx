import { View, Text } from 'react-native';
import { Logo } from '@/ui/Logo';
import { colors, fonts } from '@/theme/tokens';

export default function Index() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: colors.black }}>
      <Logo variant="reverse" width={260} />
      <Text style={{ color: colors.lightGrey, fontFamily: fonts.body }}>Fixermax Ops</Text>
    </View>
  );
}
