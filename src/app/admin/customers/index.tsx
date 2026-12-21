import { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { searchCustomers } from '@/api/customers';
import { toAppError } from '@/api/errors';
import { can } from '@/domain/roles';
import { useMe } from '@/session/SessionProvider';
import { colors } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Field } from '@/ui/Field';
import { Icon } from '@/ui/Icon';
import { Empty, ErrorBox, Skeleton } from '@/ui/States';
import { NoAccess } from '@/features/NoAccess';

export default function Customers() {
  const me = useMe();
  const ok = can(me, 'view', 'leads') || can(me, 'view', 'jobs') || can(me, 'view', 'bills');
  const [term, setTerm] = useState('');
  const q = useQuery({ queryKey: ['customers', term], queryFn: () => searchCustomers(term), enabled: ok });
  if (!ok) return <NoAccess />;
  return (
    <Screen contentStyle={{ maxWidth: 900 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}>
      <T v="display" accessibilityRole="header">Customers</T>
      <Field label="Search" value={term} onChangeText={setTerm} placeholder="Name, phone, area or address" autoCapitalize="none" />
      {q.isLoading ? <Skeleton h={240} /> : q.error ? <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} /> : !q.data?.length ? (
        <Empty icon="users" title={term ? 'No match' : 'No customers yet'} text="Customers are created automatically from leads, jobs and bills." />
      ) : (
        <Card pad={6} style={{ gap: 0 }}>
          {q.data.map((c) => (
            <Pressable key={c.id} accessibilityRole="button" onPress={() => router.push(`/admin/customers/${c.id}`)}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, backgroundColor: pressed ? colors.bg : 'transparent' })}>
              <View style={{ width: 40, height: 40, borderRadius: 999, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}><T v="bodyBold">{c.name.slice(0, 1).toUpperCase()}</T></View>
              <View style={{ flex: 1 }}>
                <T v="bodyBold">{c.name}</T>
                <T v="small">{[c.phone, c.area].filter(Boolean).join(' · ')}</T>
              </View>
              <Icon name="chev" size={18} color={colors.grey} />
            </Pressable>
          ))}
        </Card>
      )}
    </Screen>
  );
}
