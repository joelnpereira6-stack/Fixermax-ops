import { useState } from 'react';
import { Share, Switch, View } from 'react-native';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { adminUsers, tempPassword } from '@/api/users';
import { toAppError } from '@/api/errors';
import { isValidUsername } from '@/domain/username';
import { can, ROLE_LABEL, SECTIONS, type Role, type Section } from '@/domain/roles';
import { useMe } from '@/session/SessionProvider';
import { colors, fonts, radius } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Field } from '@/ui/Field';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/Segmented';
import { ErrorBox, Notice } from '@/ui/States';
import { NoAccess } from '@/features/NoAccess';
import { SECTION_HELP } from '@/features/admin/sectionHelp';

export default function NewUser() {
  const me = useMe();
  const qc = useQueryClient();
  const roles: Role[] = me.role === 'main_admin' ? ['technician', 'telecaller', 'manager'] : [
    ...(can(me, 'view', 'team') ? ['technician' as const] : []), ...(can(me, 'view', 'leads') ? ['telecaller' as const] : []),
  ];
  const [role, setRole] = useState<Role>(roles[0] ?? 'technician');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [sections, setSections] = useState<Section[]>(['jobs', 'team']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ username: string; password: string } | null>(null);
  if (!roles.length) return <NoAccess />;

  const create = async () => {
    setError(null);
    if (!name.trim()) { setError('Enter the full name'); return; }
    if (!isValidUsername(username)) { setError('Username: 3–30 small letters, numbers, dot or underscore (e.g. arun.tech)'); return; }
    const password = tempPassword();
    setBusy(true);
    try {
      await adminUsers({ op: 'create', username, password, full_name: name.trim(), phone: phone.trim() || null, role, sections: role === 'manager' ? sections : [] });
      await qc.invalidateQueries({ queryKey: ['users'] });
      setDone({ username, password });
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    const msg = `Your Fixermax login\nUsername: ${done.username}\nTemporary password: ${done.password}\nYou'll set your own password when you first sign in.`;
    return (
      <Screen back title="New user" footer={<><Button title="Share login details" icon="share" onPress={() => Share.share({ message: msg })} /><Button title="Done" kind="ghost" onPress={() => router.replace('/admin/users')} /></>}>
        <T v="display">Login created</T>
        <Card pad={20}>
          <T v="label">Username</T>
          <T v="title" selectable>{done.username}</T>
          <T v="label">Temporary password</T>
          <T testID="temp-password" selectable style={{ fontFamily: fonts.heading, fontSize: 26, letterSpacing: 1 }}>{done.password}</T>
        </Card>
        <Notice icon="lock" text="This password is shown only once. Share it now. They'll be asked to set their own password at first sign-in." />
      </Screen>
    );
  }

  return (
    <Screen back title="New user" footer={<Button title="Create login" icon="check" onPress={create} loading={busy} testID="create-user" />}>
      <Segmented value={role} onChange={setRole} options={roles.map((r) => ({ key: r, label: ROLE_LABEL[r] }))} />
      <Card pad={18}>
        <Field label="Full name" value={name} onChangeText={setName} />
        <Field label="Username" value={username} onChangeText={(t) => setUsername(t.toLowerCase().replace(/\s/g, ''))} autoCapitalize="none" placeholder="e.g. arun.tech" />
        <Field label="Phone (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      </Card>
      {role === 'manager' ? (
        <Card pad={18}>
          <T v="label">What this manager can use</T>
          {SECTIONS.map((s) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}>
              <View style={{ flex: 1 }}><T v="bodyBold">{SECTION_HELP[s][0]}</T><T v="small">{SECTION_HELP[s][1]}</T></View>
              <Switch value={sections.includes(s)} onValueChange={(on) => setSections((x) => (on ? [...x, s] : x.filter((y) => y !== s)))} accessibilityLabel={SECTION_HELP[s][0]}
                trackColor={{ true: colors.black, false: '#D6D6D2' }} thumbColor={sections.includes(s) ? colors.yellow : colors.white} />
            </View>
          ))}
          <View style={{ backgroundColor: colors.bg, borderRadius: radius.md, padding: 12 }}><T v="small">Managers can never delete anything. Only you can.</T></View>
        </Card>
      ) : null}
      {error ? <ErrorBox message={error} /> : null}
    </Screen>
  );
}
