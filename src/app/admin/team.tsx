import { RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { teamDaySummary, teamToday } from '@/api/attendance';
import { istDate } from '@/lib/dates';
import { listJobs } from '@/api/jobs';
import { toAppError } from '@/api/errors';
import { can } from '@/domain/roles';
import { fmtLongDay } from '@/lib/dates';
import { useMe } from '@/session/SessionProvider';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { Empty, ErrorBox, Skeleton } from '@/ui/States';
import { TeamList } from '@/features/admin/TeamList';
import { AlertSheet } from '@/features/team/AlertSheet';
import { useState } from 'react';
import { useLive } from '@/features/admin/useLive';
import { NoAccess } from '@/features/NoAccess';

export default function Team() {
  const me = useMe();
  const ok = can(me, 'view', 'team');
  const [alerting, setAlerting] = useState(false);
  const team = useQuery({ queryKey: ['team'], queryFn: teamToday, enabled: ok });
  const jobs = useQuery({ queryKey: ['jobs', 'open'], queryFn: () => listJobs({ statuses: ['accepted', 'reached_site'] }), enabled: ok });
  const day = useQuery({ queryKey: ['team', 'day', istDate()], queryFn: () => teamDaySummary(istDate()), enabled: ok });
  useLive(['attendance', 'jobs', 'documents'], [['team'], ['jobs']]);
  if (!ok) return <NoAccess />;
  return (
    <Screen contentStyle={{ maxWidth: 1000 }} refreshControl={<RefreshControl refreshing={team.isRefetching} onRefresh={() => { team.refetch(); }} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T v="display" accessibilityRole="header">Team</T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title="Alert" icon="bell" kind="secondary" size="md" onPress={() => setAlerting(true)} testID="alert-group" />
          <Button title="Add user" icon="plus" size="md" onPress={() => router.push('/admin/users/new')} />
        </View>
      </View>
      <AlertSheet visible={alerting} onClose={() => setAlerting(false)} />
      <T v="muted">{fmtLongDay()} · check-ins update live</T>
      {team.isLoading ? <Skeleton h={240} /> : team.error ? <ErrorBox message={toAppError(team.error).message} onRetry={() => team.refetch()} /> : !team.data?.length ? (
        <Empty icon="users" title="No team members yet" text="Tap Add user to create technician and telecaller logins." />
      ) : <Card pad={18}><TeamList team={team.data} jobs={jobs.data ?? []} day={day.data} /></Card>}
    </Screen>
  );
}
