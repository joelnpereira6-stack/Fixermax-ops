import { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { listUsers } from '@/api/users';
import { toAppError } from '@/api/errors';
import { can, ROLE_LABEL, type Role } from '@/domain/roles';
import { useMe } from '@/session/SessionProvider';
import { colors } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { Pill } from '@/ui/Pill';
import { Segmented } from '@/ui/Segmented';
import { Empty, ErrorBox, Skeleton } from '@/ui/States';
import { NoAccess } from '@/features/NoAccess';

const ROLE_PILL: Record<Role, [string, string]> = { main_admin: [colors.black, colors.white], manager: [colors.yellow, colors.black], technician: [colors.infoBg, colors.infoText], telecaller: ['#F1E6FF', '#5B2A9E'] };

export default function Users() {
  const me = useMe();
  const ok = me.role === 'main_admin' || can(me, 'view', 'team') || can(me, 'view', 'leads');
  const [tab, setTab] = useState<'all' | Role>('all');
  const q = useQuery({ queryKey: ['users'], queryFn: listUsers, enabled: ok });
  if (!ok) return <NoAccess />;
  const list = (q.data ?? []).filter((u) => tab === 'all' || u.role === tab);
  const count = (r: Role) => (q.data ?? []).filter((u) => u.role === r).length;
  return (
    <Screen contentStyle={{ maxWidth: 1000 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T v="display" accessibilityRole="header">Users</T>
        <Button title="Add user" icon="plus" size="md" onPress={() => router.push('/admin/users/new')} />
      </View>
      <Segmented value={tab} onChange={setTab} options={[{ key: 'all', label: `All · ${q.data?.length ?? 0}` }, { key: 'manager', label: `Managers · ${count('manager')}` }, { key: 'technician', label: `Technicians · ${count('technician')}` }, { key: 'telecaller', label: `Telecallers · ${count('telecaller')}` }]} />
      {q.isLoading ? <Skeleton h={240} /> : q.error ? <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} /> : !list.length ? <Empty icon="user" title="No users here" /> : (
        <Card pad={6} style={{ gap: 0 }}>
          {list.map((u) => (
            <Pressable key={u.id} accessibilityRole="button" onPress={() => router.push(`/admin/users/${u.id}`)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, backgroundColor: pressed ? colors.bg : 'transparent', flexWrap: 'wrap' })}>
              <View style={{ width: 40, height: 40, borderRadius: 999, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}><T v="bodyBold">{u.full_name.slice(0, 1).toUpperCase()}</T></View>
              <View style={{ flex: 1, minWidth: 140 }}><T v="bodyBold">{u.full_name}</T><T v="small">{u.username}</T></View>
              <Pill text={ROLE_LABEL[u.role]} bg={ROLE_PILL[u.role][0]} fg={ROLE_PILL[u.role][1]} />
              <Pill text={u.active ? 'Active' : 'Disabled'} bg={u.active ? colors.successBg : colors.dangerBg} fg={u.active ? colors.success : colors.danger} />
            </Pressable>
          ))}
        </Card>
      )}
    </Screen>
  );
}
