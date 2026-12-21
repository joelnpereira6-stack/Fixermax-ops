import { useState } from 'react';
import { Redirect, router } from 'expo-router';
import { changePassword } from '@/api/auth';
import { toAppError } from '@/api/errors';
import { useSession } from '@/session/SessionProvider';
import { routeFor } from '@/session/routeFor';
import { Screen } from '@/ui/Screen';
import { Field } from '@/ui/Field';
import { Button } from '@/ui/Button';
import { T } from '@/ui/Text';
import { ErrorBox } from '@/ui/States';
import { useToast } from '@/ui/Toast';

export default function ChangePassword() {
  const { profile, setProfile, signOut } = useSession();
  const toast = useToast();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!profile) return <Redirect href="/login" />;

  const save = async () => {
    setError(null);
    if (a.length < 8) { setError('Use at least 8 characters'); return; }
    if (a !== b) { setError('The two passwords do not match'); return; }
    setBusy(true);
    try {
      await changePassword(a);
      const p = { ...profile, must_change_password: false };
      setProfile(p);
      toast('Password saved', 'ok');
      router.replace(routeFor(p));
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen footer={<><Button title="Save new password" onPress={save} loading={busy} /><Button title="Sign out" kind="ghost" onPress={signOut} size="md" /></>}>
      <T v="display" accessibilityRole="header">Set your password</T>
      <T v="muted">Hi {profile.full_name}. Choose a new password only you know. You'll use it from now on.</T>
      <Field label="New password" value={a} onChangeText={setA} secureTextEntry autoComplete="new-password" textContentType="newPassword" />
      <Field label="Type it again" value={b} onChangeText={setB} secureTextEntry autoComplete="new-password" onSubmitEditing={save} />
      {error ? <ErrorBox message={error} /> : null}
    </Screen>
  );
}
