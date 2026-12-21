import { useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { listJobs } from '@/api/jobs';
import { listStaff } from '@/api/users';
import { toAppError } from '@/api/errors';
import type { JobStatus } from '@/domain/jobs';
import { can } from '@/domain/roles';
import { istDate } from '@/lib/dates';
import { useMe } from '@/session/SessionProvider';
import { Screen } from '@/ui/Screen';
import { T } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/Segmented';
import { Empty, ErrorBox, Skeleton } from '@/ui/States';
import { JobCard } from '@/features/tech/JobCard';
import { useLive } from '@/features/admin/useLive';
import { NoAccess } from '@/features/NoAccess';

type Tab = 'open' | 'today' | 'tobill' | 'done';
const FILTER: Record<Tab, { statuses?: JobStatus[]; today?: boolean }> = {
  open: { statuses: ['assigned', 'accepted', 'reached_site'] },
  today: { today: true },
  tobill: { statuses: ['completed'] },
  done: { statuses: ['billed', 'cancelled'] },
};

export default function AdminJobs() {
  const me = useMe();
  const [tab, setTab] = useState<Tab>('open');
  const ok = can(me, 'view', 'jobs');
  const t = istDate();
  const f = FILTER[tab];
  const q = useQuery({
    queryKey: ['jobs', 'admin', tab],
    queryFn: () => listJobs(f.today ? { from: `${t}T00:00:00+05:30`, to: `${t}T23:59:59+05:30` } : { statuses: f.statuses }),
    enabled: ok,
  });
  const techs = useQuery({ queryKey: ['staff', 'technician'], queryFn: () => listStaff('technician'), enabled: ok });
  useLive(['jobs', 'job_events'], [['jobs']]);
  if (!ok) return <NoAccess />;
  const name = (id: string | null) => techs.data?.find((x) => x.id === id)?.full_name ?? 'Unassigned';
  return (
    <Screen contentStyle={{ maxWidth: 1000 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T v="display" accessibilityRole="header">Jobs</T>
        {can(me, 'edit', 'jobs') ? <Button title="New job" icon="plus" size="md" onPress={() => router.push('/admin/jobs/new')} /> : null}
      </View>
      <Segmented value={tab} onChange={setTab} options={[{ key: 'open', label: 'Open' }, { key: 'today', label: 'Today' }, { key: 'tobill', label: 'To bill' }, { key: 'done', label: 'Done' }]} />
      {q.isLoading ? <><Skeleton /><Skeleton /></> : q.error ? <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} /> : !q.data?.length ? (
        <Empty icon="brief" title="No jobs here" />
      ) : (
        <View style={{ gap: 12 }}>
          {q.data.map((j) => (
            <View key={j.id} style={{ gap: 4 }}>
              <JobCard job={j} showDay onPress={() => router.push(`/admin/jobs/${j.id}`)} />
              <T v="small" style={{ paddingLeft: 6 }}>#FX-{j.job_no} · {name(j.technician_id)}</T>
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}
