import { RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { teamDaySummary, teamToday } from '@/api/attendance';
import { listJobs } from '@/api/jobs';
import { listLeads } from '@/api/leads';
import { listDocuments } from '@/api/documents';
import { can } from '@/domain/roles';
import { formatINR } from '@/domain/money';
import { fmtLongDay, istDate } from '@/lib/dates';
import { useMe } from '@/session/SessionProvider';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { Empty, Skeleton } from '@/ui/States';
import { StatCard } from '@/features/admin/StatCard';
import { TeamList } from '@/features/admin/TeamList';
import { useLive } from '@/features/admin/useLive';

export default function Dashboard() {
  const me = useMe();
  const today = istDate();
  const seeTeam = can(me, 'view', 'team');
  const seeJobs = can(me, 'view', 'jobs');
  const seeLeads = can(me, 'view', 'leads');
  const seeBills = can(me, 'view', 'bills');
  const team = useQuery({ queryKey: ['team'], queryFn: teamToday, enabled: seeTeam });
  const teamDay = useQuery({ queryKey: ['team', 'day', istDate()], queryFn: () => teamDaySummary(istDate()), enabled: seeTeam });
  const jobs = useQuery({ queryKey: ['jobs', 'open'], queryFn: () => listJobs({ statuses: ['assigned', 'accepted', 'reached_site', 'completed'] }), enabled: seeJobs || seeTeam });
  const leads = useQuery({ queryKey: ['leads', 'all'], queryFn: () => listLeads({ statuses: ['new', 'follow_up'] }), enabled: seeLeads });
  const bills = useQuery({ queryKey: ['docs', 'invoice', 'all', ''], queryFn: () => listDocuments({ kind: 'invoice' }), enabled: seeBills });
  useLive(['attendance', 'jobs', 'job_events', 'leads', 'documents'], [['team'], ['jobs'], ['leads'], ['docs']]);

  const techs = (team.data ?? []).filter((p) => p.role === 'technician');
  const inCount = techs.filter((p) => p.attendance).length;
  const missing = techs.filter((p) => !p.attendance).map((p) => p.full_name.split(' ')[0]);
  const js = jobs.data ?? [];
  const due = (leads.data ?? []).filter((l) => l.status === 'new' || (l.follow_up_on ?? '') <= today);
  const billedToday = (bills.data ?? []).filter((d) => d.doc_date === today);

  return (
    <Screen contentStyle={{ maxWidth: 1200 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => { team.refetch(); jobs.refetch(); leads.refetch(); bills.refetch(); }} />}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <View style={{ gap: 4 }}>
          <T v="display" accessibilityRole="header">Dashboard</T>
          <T v="muted">{fmtLongDay()} · live</T>
        </View>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          {me.role === 'main_admin' || can(me, 'view', 'team') || can(me, 'view', 'leads') ? <Button title="Add user" icon="user" kind="secondary" size="md" onPress={() => router.push('/admin/users/new')} /> : null}
          {can(me, 'edit', 'jobs') ? <Button title="New job" icon="plus" size="md" onPress={() => router.push('/admin/jobs/new')} /> : null}
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {seeTeam ? <StatCard label="Checked in" value={team.data ? `${inCount} / ${techs.length}` : '–'} sub={missing.length ? `${missing.slice(0, 3).join(', ')} not yet` : 'Everyone is in'} /> : null}
        {seeJobs ? <StatCard label="Open jobs" value={jobs.data ? String(js.length) : '–'} sub={`${js.filter((j) => j.status === 'reached_site').length} on site · ${js.filter((j) => j.status === 'completed').length} to bill`} /> : null}
        {seeLeads ? <StatCard label="Leads to call" value={leads.data ? String(due.length) : '–'} sub="New and due today" /> : null}
        {seeBills ? <StatCard accent label="Billed today" value={bills.data ? formatINR(billedToday.reduce((s, d) => s + d.total_paise, 0)) : '–'} sub={`${billedToday.length} invoices`} /> : null}
      </View>
      {seeTeam ? (
        <Card pad={20}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T v="heading">Team today</T>
            <Button title="View all" kind="ghost" size="md" onPress={() => router.push('/admin/team')} />
          </View>
          {team.isLoading ? <Skeleton h={160} /> : techs.length ? <TeamList team={team.data ?? []} jobs={js} day={teamDay.data} /> : <Empty icon="users" title="No technicians yet" text="Tap Add user to create a technician login." />}
        </Card>
      ) : null}
      {!seeTeam && !seeJobs && !seeLeads && !seeBills ? <Empty icon="lock" title="Nothing switched on yet" text="Ask the main admin to give you access to a section." /> : null}
    </Screen>
  );
}
