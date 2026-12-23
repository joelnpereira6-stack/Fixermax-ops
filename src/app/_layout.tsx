import { useCallback, useState } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useAppFonts } from '@/theme/useAppFonts';
import { colors } from '@/theme/tokens';
import { ToastHost } from '@/ui/Toast';
import { Splash } from '@/ui/Splash';
import { SessionProvider, useSession } from '@/session/SessionProvider';
import '@/features/tracking/tracker';
import { UpdatePrompt } from '@/features/update/UpdatePrompt';
import { usePush } from '@/features/push/usePush';
import { NoticePopup } from '@/features/notices/NoticePopup';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 15_000, refetchOnWindowFocus: true }, mutations: { retry: 0 } },
});

function Gate() {
  const { loading } = useSession();
  const [animDone, setAnimDone] = useState(false);
  const done = useCallback(() => setAnimDone(true), []);
  if (loading || !animDone) return <Splash onDone={done} />;
  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'fade' }} />
      <SignedInOnly><UpdatePrompt /></SignedInOnly>
    </>
  );
}

function SignedInOnly({ children }: { children: React.ReactNode }) {
  const { profile } = useSession();
  usePush(profile?.id ?? null, profile?.role ?? null);
  return profile ? <>{children}<NoticePopup userId={profile.id} /></> : null;
}

export default function RootLayout() {
  const fonts = useAppFonts();
  if (!fonts) return null; // native splash stays up until fonts are ready
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ToastHost>
          <SessionProvider>
            <StatusBar style="dark" />
            <Gate />
          </SessionProvider>
        </ToastHost>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
