import { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { listActivity } from '@/api/activity';
import { listUsers } from '@/api/users';
import { toAppError } from '@/api/errors';
import type { ActivityRow } from '@/api/types';
import { activityText } from '@/domain/activityText';
import { can } from '@/domain/roles';
import { fmtDay, fmtTime, istDate } from '@/lib/dates';
import { useMe } from '@/session/SessionProvider';
import { colors, radius } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { Empty, ErrorBox, Skeleton } from '@/ui/States';
import { NoAccess } from '@/features/NoAccess';
import { useLive } from '@/features/admin/useLive';

type F = 'all' | 'today' | 'deletes' | 'logins';

export default function Activity() {
  const me = useMe();
  const ok = can(me, 'view', 'activity');
  const [f, setF] = useState<F>('today');
  const [open, setOpen] = useState<ActivityRow | null>(null);
  const people = useQuery({ queryKey: ['users'], queryFn: listUsers, enabled: ok });
  const q = useInfiniteQuery({
    queryKey: ['activity', f],
    enabled: ok,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => listActivity({
      before: pageParam || undefined,
      since: f === 'today' ? `${istDate()}T00:00:00+05:30` : undefined,
      action: f === 'deletes' ? 'delete' : f === 'logins' ? 'sign_in' : undefined,
    }),
    getNextPageParam: (last) => (last.length === 100 ? last[last.length - 1].id : undefined),
  });
  useLive(['jobs', 'documents', 'leads', 'attendance'], [['activity']]);
  if (!ok) return <NoAccess />;
  const names = Object.fromEntries((people.data ?? []).map((p) => [p.id, p.full_name]));
  const rows = (q.data?.pages.flat() ?? []).filter((r) => r.table_name !== 'job_events');
  return (
    <Screen contentStyle={{ maxWidth: 1000 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}>
      <T v="display" accessibilityRole="header">Activity log</T>
      <T v="muted">Every action by everyone. Only you can see this, and nobody can edit it.</T>
      <Segmented value={f} onChange={setF} options={[{ key: 'today', label: 'Today' }, { key: 'all', label: 'All' }, { key: 'deletes', label: 'Deletes' }, { key: 'logins', label: 'Sign-ins' }]} />
      {q.isLoading ? <Skeleton h={300} /> : q.error ? <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} /> : !rows.length ? <Empty icon="activity" title="Nothing yet" /> : (
        <Card pad={6} style={{ gap: 0 }}>
          {rows.map((r) => (
            <Pressable key={r.id} accessibilityRole="button" onPress={() => setOpen(r)} style={({ pressed }) => ({ flexDirection: 'row', gap: 12, padding: 12, borderRadius: radius.md, backgroundColor: pressed ? colors.bg : 'transparent', alignItems: 'center' })}>
              <View style={{ width: 8, height: 8, borderRadius: 999, backgroundColor: r.action === 'delete' ? colors.danger : colors.yellow }} />
              <View style={{ flex: 1 }}>
                <T>{activityText(r, names)}</T>
                <T v="small">{fmtDay(r.at)}, {fmtTime(r.at)}</T>
              </View>
            </Pressable>
          ))}
        </Card>
      )}
      {q.hasNextPage ? <Button title="Load more" kind="secondary" size="md" loading={q.isFetchingNextPage} onPress={() => { q.fetchNextPage(); }} /> : null}
      <Sheet visible={!!open} onClose={() => setOpen(null)} title="Details">
        {open ? <>
          <T v="bodyBold">{activityText(open, names)}</T>
          <T v="small">{fmtDay(open.at)}, {fmtTime(open.at)} · {open.table_name ?? 'app'} · {open.action}</T>
          {open.before ? <><T v="label">Before</T><T v="small" selectable>{JSON.stringify(open.before, null, 1).slice(0, 1500)}</T></> : null}
          {open.after ? <><T v="label">After</T><T v="small" selectable>{JSON.stringify(open.after, null, 1).slice(0, 1500)}</T></> : null}
        </> : null}
      </Sheet>
    </Screen>
  );
}
