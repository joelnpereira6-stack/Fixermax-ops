import { RefreshControl } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { teamToday } from '@/api/attendance';
import { listJobs } from '@/api/jobs';
import { toAppError } from '@/api/errors';
import { can } from '@/domain/roles';
import { fmtLongDay } from '@/lib/dates';
import { useMe } from '@/session/SessionProvider';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Empty, ErrorBox, Skeleton } from '@/ui/States';
import { TeamList } from '@/features/admin/TeamList';
import { useLive } from '@/features/admin/useLive';
import { NoAccess } from '@/features/NoAccess';

export default function Team() {
  const me = useMe();
  const ok = can(me, 'view', 'team');
  const team = useQuery({ queryKey: ['team'], queryFn: teamToday, enabled: ok });
  const jobs = useQuery({ queryKey: ['jobs', 'open'], queryFn: () => listJobs({ statuses: ['accepted', 'reached_site'] }), enabled: ok });
  useLive(['attendance', 'jobs'], [['team'], ['jobs']]);
  if (!ok) return <NoAccess />;
  return (
    <Screen contentStyle={{ maxWidth: 1000 }} refreshControl={<RefreshControl refreshing={team.isRefetching} onRefresh={() => { team.refetch(); }} />}>
      <T v="display" accessibilityRole="header">Team</T>
      <T v="muted">{fmtLongDay()} · check-ins update live</T>
      {team.isLoading ? <Skeleton h={240} /> : team.error ? <ErrorBox message={toAppError(team.error).message} onRetry={() => team.refetch()} /> : !team.data?.length ? (
        <Empty icon="users" title="No team members yet" text="Add technicians and telecallers in Users." />
      ) : <Card pad={18}><TeamList team={team.data} jobs={jobs.data ?? []} /></Card>}
    </Screen>
  );
}
