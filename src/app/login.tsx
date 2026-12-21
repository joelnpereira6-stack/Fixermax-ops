import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { signIn } from '@/api/auth';
import { isConfigured } from '@/api/supabase';
import { toAppError } from '@/api/errors';
import { useSession } from '@/session/SessionProvider';
import { routeFor } from '@/session/routeFor';
import { colors, radius } from '@/theme/tokens';
import { Logo } from '@/ui/Logo';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { T } from '@/ui/Text';
import { ErrorBox } from '@/ui/States';
import { Icon } from '@/ui/Icon';

export default function Login() {
  const { profile, setProfile } = useSession();
  const insets = useSafeAreaInsets();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (profile) return <Redirect href={routeFor(profile)} />;

  const submit = async () => {
    setError(null);
    if (!username.trim() || !password) { setError('Enter your username and password'); return; }
    setBusy(true);
    try {
      const p = await signIn(username, password);
      setProfile(p);
      router.replace(routeFor(p));
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.black }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <View style={{ height: 250 + insets.top, paddingTop: insets.top, alignItems: 'center', justifyContent: 'center' }}>
          <Logo variant="reverse" width={250} />
        </View>
        <View style={{ flex: 1, backgroundColor: colors.white, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: 24, paddingBottom: 24 + insets.bottom, gap: 18, alignItems: 'center' }}>
          <View style={{ width: '100%', maxWidth: 420, gap: 18 }}>
            <View style={{ gap: 6 }}>
              <T v="title" accessibilityRole="header">Sign in</T>
              <T v="muted">Use the login your Fixermax admin gave you.</T>
            </View>
            {!isConfigured ? <ErrorBox message="The app is not connected to the database yet." /> : null}
            <Field label="Username" value={username} onChangeText={(t) => setUsername(t.toLowerCase().trim())} autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" returnKeyType="next" placeholder="e.g. rahul.tech" />
            <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" textContentType="password" returnKeyType="go" onSubmitEditing={submit} />
            {error ? <ErrorBox message={error} /> : null}
            <Button title="Sign in" onPress={submit} loading={busy} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <Icon name="lock" size={15} color={colors.grey} />
              <T v="small">You stay signed in on this device</T>
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
