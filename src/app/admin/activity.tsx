import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { listActivity } from '@/api/activity';
import { listUsers } from '@/api/users';
import { toAppError } from '@/api/errors';
import type { ActivityRow } from '@/api/types';
import { activityText } from '@/domain/activityText';
import { activityChanges, activityLink } from '@/domain/activityDetails';
import { can } from '@/domain/roles';
import { fmtDay, fmtTime, istDate } from '@/lib/dates';
import { useMe } from '@/session/SessionProvider';
import { colors, radius } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Button, IconButton } from '@/ui/Button';
import { DateField } from '@/ui/DateField';
import { addDays, dayRangeIST } from '@/lib/calendar';
import { Segmented } from '@/ui/Segmented';
import { Sheet } from '@/ui/Sheet';
import { Empty, ErrorBox, Skeleton } from '@/ui/States';
import { NoAccess } from '@/features/NoAccess';
import { useLive } from '@/features/admin/useLive';

type F = 'day' | 'all' | 'deletes' | 'logins';

export default function Activity() {
  const me = useMe();
  const ok = can(me, 'view', 'activity');
  const [f, setF] = useState<F>('day');
  const [day, setDay] = useState(istDate());
  const [open, setOpen] = useState<ActivityRow | null>(null);
  const [code, setCode] = useState(false);
  const people = useQuery({ queryKey: ['users'], queryFn: listUsers, enabled: ok });
  const q = useInfiniteQuery({
    queryKey: ['activity', f, f === 'day' ? day : ''],
    enabled: ok,
    initialPageParam: 0,
    queryFn: ({ pageParam }) => listActivity({
      before: pageParam || undefined,
      since: f === 'day' ? dayRangeIST(day).from : undefined,
      until: f === 'day' ? dayRangeIST(day).to : undefined,
      action: f === 'logins' ? 'sign_in' : undefined,
    }),
    getNextPageParam: (last) => (last.length === 100 ? last[last.length - 1].id : undefined),
  });
  useLive(['jobs', 'documents', 'leads', 'attendance'], [['activity']]);
  if (!ok) return <NoAccess />;
  const names = Object.fromEntries((people.data ?? []).map((p) => [p.id, p.full_name]));
  const isDelete = (r: ActivityRow) => r.action === 'delete' || (r.action === 'update' && !r.before?.deleted_at && !!r.after?.deleted_at);
  const rows = (q.data?.pages.flat() ?? []).filter((r) => r.table_name !== 'job_events' && (f !== 'deletes' || isDelete(r)));
  return (
    <Screen contentStyle={{ maxWidth: 1000 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}>
      <T v="display" accessibilityRole="header">Activity log</T>
      <T v="muted">Every action by everyone. Only you can see this, and nobody can edit it.</T>
      <Segmented value={f} onChange={setF} options={[{ key: 'day', label: 'By date' }, { key: 'all', label: 'Latest' }, { key: 'deletes', label: 'Deletes' }, { key: 'logins', label: 'Sign-ins' }]} />
      {f === 'day' ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
          <IconButton icon="back" label="Previous day" onPress={() => setDay(addDays(day, -1))} bg={colors.white} size={54} />
          <View style={{ flex: 1 }}><DateField label="Date" value={day} onChange={(d) => setDay(d ?? istDate())} max={istDate()} testID="activity-date" /></View>
          <IconButton icon="chev" label="Next day" onPress={() => day < istDate() && setDay(addDays(day, 1))} bg={colors.white} size={54} />
        </View>
      ) : null}
      {q.isLoading ? <Skeleton h={300} /> : q.error ? <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} /> : !rows.length ? <Empty icon="activity" title={f === 'day' ? 'Nothing on this day' : 'Nothing yet'} /> : (
        <Card pad={6} style={{ gap: 0 }}>
          {rows.map((r) => (
            <Pressable key={r.id} accessibilityRole="button" onPress={() => setOpen(r)} style={({ pressed }) => ({ flexDirection: 'row', gap: 12, padding: 12, borderRadius: radius.md, backgroundColor: pressed ? colors.bg : 'transparent', alignItems: 'center' })}>
              <View style={{ width: 8, height: 8, borderRadius: 999, backgroundColor: isDelete(r) ? colors.danger : colors.yellow }} />
              <View style={{ flex: 1 }}>
                <T>{activityText(r, names)}</T>
                <T v="small">{fmtDay(r.at)}, {fmtTime(r.at)}</T>
              </View>
            </Pressable>
          ))}
        </Card>
      )}
      {q.hasNextPage ? <Button title="Load more" kind="secondary" size="md" loading={q.isFetchingNextPage} onPress={() => { q.fetchNextPage(); }} /> : null}
      <Sheet visible={!!open} onClose={() => { setOpen(null); setCode(false); }} title="What happened">
        {open ? <>
          <T v="bodyBold" style={{ fontSize: 17 }}>{activityText(open, names)}</T>
          <T v="small">{fmtDay(open.at)}, {fmtTime(open.at)}</T>
          {(() => {
            const lines = activityChanges(open, names);
            return lines.length ? <View style={{ gap: 4 }}>{lines.map((l, i) => <T key={i}>• {l}</T>)}</View> : null;
          })()}
          {(() => {
            const link = activityLink(open);
            return link ? <Button title={link.label} icon="chev" onPress={() => { setOpen(null); router.push(link.href); }} testID="activity-open" /> : null;
          })()}
          <Button title={code ? 'Hide code' : 'Show code'} kind="secondary" size="md" onPress={() => setCode(!code)} testID="activity-code" />
          {code ? <>
            <T v="small">{open.table_name ?? 'app'} · {open.action}{open.row_id ? ` · ${open.row_id}` : ''}</T>
            {open.before ? <><T v="label">Before</T><T v="small" selectable>{JSON.stringify(open.before, null, 1).slice(0, 1500)}</T></> : null}
            {open.after ? <><T v="label">After</T><T v="small" selectable>{JSON.stringify(open.after, null, 1).slice(0, 1500)}</T></> : null}
          </> : null}
        </> : null}
      </Sheet>
    </Screen>
  );
}
