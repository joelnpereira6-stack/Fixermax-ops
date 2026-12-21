import { useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { listJobs } from '@/api/jobs';
import { toAppError } from '@/api/errors';
import { useMe } from '@/session/SessionProvider';
import { Screen } from '@/ui/Screen';
import { T } from '@/ui/Text';
import { Empty, ErrorBox, Skeleton } from '@/ui/States';
import { JobCard } from '@/features/tech/JobCard';
import { Segmented } from '@/ui/Segmented';

export default function TechJobs() {
  const me = useMe();
  const [tab, setTab] = useState<'open' | 'done'>('open');
  const q = useQuery({
    queryKey: ['jobs', 'mine', me.id, tab],
    queryFn: () => listJobs({ technicianId: me.id, statuses: tab === 'open' ? ['assigned', 'accepted', 'reached_site', 'completed'] : ['billed', 'cancelled'] }),
  });
  return (
    <Screen refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}>
      <T v="display" accessibilityRole="header">Jobs</T>
      <Segmented value={tab} onChange={setTab} options={[{ key: 'open', label: 'Open' }, { key: 'done', label: 'Done' }]} />
      {q.isLoading ? <><Skeleton /><Skeleton /><Skeleton /></> : q.error ? (
        <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} />
      ) : !q.data?.length ? (
        <Empty icon="brief" title={tab === 'open' ? 'No open jobs' : 'Nothing finished yet'} />
      ) : (
        <View style={{ gap: 12 }}>{q.data.map((j) => <JobCard key={j.id} job={j} showDay onPress={() => router.push(`/tech/jobs/${j.id}`)} />)}</View>
      )}
    </Screen>
  );
}
