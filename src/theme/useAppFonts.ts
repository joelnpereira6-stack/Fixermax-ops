import { useFonts } from 'expo-font';
import { Saira_700Bold } from '@expo-google-fonts/saira/700Bold';
import { Saira_800ExtraBold_Italic } from '@expo-google-fonts/saira/800ExtraBold_Italic';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';

/** Loads only the five weights the app uses (keeps the web bundle small). */
export function useAppFonts(): boolean {
  const [loaded] = useFonts({ Saira_700Bold, Saira_800ExtraBold_Italic, Inter_400Regular, Inter_500Medium, Inter_600SemiBold });
  return loaded;
}
