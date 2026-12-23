import { useState } from 'react';
import { Share, Switch, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { adminUsers, listUsers, removeUser, tempPassword } from '@/api/users';
import { router } from 'expo-router';
import { ConfirmSheet } from '@/ui/ConfirmSheet';
import { toAppError } from '@/api/errors';
import { ROLE_LABEL, SECTIONS, type Section } from '@/domain/roles';
import { useMe } from '@/session/SessionProvider';
import { colors, fonts } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { Pill } from '@/ui/Pill';
import { Sheet } from '@/ui/Sheet';
import { ErrorBox, Notice, Skeleton } from '@/ui/States';
import { useToast } from '@/ui/Toast';
import { SECTION_HELP } from '@/features/admin/sectionHelp';

export default function UserDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['users'], queryFn: listUsers });
  const [busy, setBusy] = useState<string | null>(null);
  const [pw, setPw] = useState<string | null>(null);
  const [rm, setRm] = useState(false);
  const u = q.data?.find((x) => x.id === id);
  if (!u) return <Screen back title="User">{q.isLoading ? <Skeleton h={200} /> : <ErrorBox message="User not found" />}</Screen>;
  const isMain = me.role === 'main_admin';
  const self = u.id === me.id;

  const act = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try { await fn(); await qc.invalidateQueries({ queryKey: ['users'] }); toast(ok, 'ok'); }
    catch (e) { toast(toAppError(e).message, 'error'); }
    finally { setBusy(null); }
  };
  const toggleSection = (s: Section, on: boolean) => {
    const next = on ? [...u.sections, s] : u.sections.filter((x) => x !== s);
    return act(`s-${s}`, () => adminUsers({ op: 'update', user_id: u.id, sections: next }), `${SECTION_HELP[s][0]} ${on ? 'on' : 'off'}`);
  };
  const reset = () => {
    const p = tempPassword();
    return act('reset', async () => { await adminUsers({ op: 'reset_password', user_id: u.id, password: p }); setPw(p); }, 'Password reset');
  };

  return (
    <Screen back title={u.full_name} contentStyle={{ maxWidth: 700 }}>
      <Card pad={20}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View><T v="title">{u.full_name}</T><T v="muted">{ROLE_LABEL[u.role]} · {u.username}</T></View>
          <Pill text={u.active ? 'Active' : 'Disabled'} bg={u.active ? colors.successBg : colors.dangerBg} fg={u.active ? colors.success : colors.danger} />
        </View>
        {u.phone ? <T v="small">Phone: {u.phone}</T> : null}
      </Card>
      {u.role === 'manager' ? (
        <Card pad={18}>
          <T v="label">What {u.full_name.split(' ')[0]} can use</T>
          {SECTIONS.map((s) => (
            <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}>
              <View style={{ flex: 1 }}><T v="bodyBold">{SECTION_HELP[s][0]}</T><T v="small">{SECTION_HELP[s][1]}</T></View>
              <Switch disabled={!isMain || busy !== null} value={u.sections.includes(s)} onValueChange={(on) => toggleSection(s, on)} accessibilityLabel={SECTION_HELP[s][0]}
                trackColor={{ true: colors.black, false: '#D6D6D2' }} thumbColor={u.sections.includes(s) ? colors.yellow : colors.white} />
            </View>
          ))}
          <T v="small">Managers can never delete. Only you can.</T>
        </Card>
      ) : null}
      {!self && u.role !== 'main_admin' ? (
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <Button title="Reset password" icon="lock" kind="secondary" size="md" loading={busy === 'reset'} onPress={reset} />
          <Button title={u.active ? 'Disable login' : 'Enable login'} icon={u.active ? 'x' : 'check'} kind={u.active ? 'danger' : 'dark'} size="md" loading={busy === 'active'}
            onPress={() => act('active', () => adminUsers({ op: 'set_active', user_id: u.id, active: !u.active }), u.active ? 'Login disabled' : 'Login enabled')} />
          {isMain ? <Button title="Remove user" icon="x" kind="secondary" size="md" onPress={() => setRm(true)} testID="remove-user" /> : null}
        </View>
      ) : null}
      <ConfirmSheet visible={rm} onClose={() => setRm(false)} title={`Remove ${u.full_name}?`} confirm="Remove user" danger
        text="They can never sign in again and disappear from staff lists. Everything they did (jobs, bills, attendance, calls) stays in reports and the activity log. Their open leads go back to unassigned, and the username becomes free to use again."
        onConfirm={async () => {
          try {
            await adminUsers({ op: 'set_active', user_id: u.id, active: false }).catch(() => undefined);
            await removeUser(u.id);
            await qc.invalidateQueries();
            toast('User removed', 'ok');
            router.back();
          } catch (e) { toast(toAppError(e).message, 'error'); }
        }} />
      {!u.active ? <Notice icon="lock" text="This person is signed out everywhere and can't see any data." /> : null}
      <Sheet visible={!!pw} onClose={() => setPw(null)} title="New temporary password"
        footer={<Button title="Share" icon="share" onPress={() => Share.share({ message: `Fixermax login\nUsername: ${u.username}\nTemporary password: ${pw}` })} />}>
        <T selectable style={{ fontFamily: fonts.heading, fontSize: 28, letterSpacing: 1 }}>{pw}</T>
        <T v="small">Shown only once. They'll set their own password at next sign-in.</T>
      </Sheet>
    </Screen>
  );
}
