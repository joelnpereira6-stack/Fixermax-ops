import { Linking, RefreshControl, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { attendanceFor, daySummary } from '@/api/attendance';
import { eventsByUser } from '@/api/jobs';
import { listExpenses } from '@/api/expenses';
import { routeFor } from '@/api/points';
import { listActivity } from '@/api/activity';
import { listUsers } from '@/api/users';
import { toAppError } from '@/api/errors';
import { can } from '@/domain/roles';
import { STATUS_LABEL } from '@/domain/jobs';
import { formatINR } from '@/domain/money';
import { incentiveFor } from '@/domain/incentive';
import { activityText } from '@/domain/activityText';
import { fmtLongDay, fmtTime } from '@/lib/dates';
import { dayRangeIST } from '@/lib/calendar';
import { mapsLink } from '@/lib/location';
import { useMe } from '@/session/SessionProvider';
import { colors, fonts } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Icon, type IconName } from '@/ui/Icon';
import { ErrorBox, Notice, Skeleton } from '@/ui/States';
import { NoAccess } from '@/features/NoAccess';
import { RouteMap } from '@/features/maps/RouteMap';
import type { MapPin } from '@/features/maps/mapHtml';
import { routeStats, thinPoints } from '@/features/tracking/route';
import { CATEGORY } from '@/features/expenses/AddExpenseSheet';
import { ReopenDay } from '@/features/team/ReopenDay';
import { OfficeAttendance } from '@/features/team/OfficeAttendance';

type Item = { at: string; icon: IconName; title: string; sub?: string; lat?: number | null; lng?: number | null };

export default function StaffDay() {
  const { id, day } = useLocalSearchParams<{ id: string; day: string }>();
  const me = useMe();
  const ok = can(me, 'view', 'team');
  const { from, to } = dayRangeIST(day);
  const people = useQuery({ queryKey: ['users'], queryFn: listUsers, enabled: ok });
  const sum = useQuery({ queryKey: ['day', id, day], queryFn: () => daySummary(id, day), enabled: ok });
  const att = useQuery({ queryKey: ['attendance', id, day], queryFn: () => attendanceFor(id, day), enabled: ok });
  const pts = useQuery({ queryKey: ['route', id, day], queryFn: () => routeFor(id, from, to), enabled: ok });
  const ev = useQuery({ queryKey: ['events', id, day], queryFn: () => eventsByUser(id, from, to), enabled: ok });
  const exp = useQuery({ queryKey: ['expenses', id, day], queryFn: () => listExpenses({ from: day, to: day, userId: id }), enabled: ok });
  const act = useQuery({ queryKey: ['activity', id, day], queryFn: () => listActivity({ actorId: id, since: from, until: to }), enabled: ok && me.role === 'main_admin' });
  if (!ok) return <NoAccess />;

  const person = people.data?.find((u) => u.id === id);
  const names = Object.fromEntries((people.data ?? []).map((u) => [u.id, u.full_name]));
  const a = att.data;
  const route = thinPoints(pts.data ?? []);
  const stats = routeStats(route);

  const items: Item[] = [];
  if (a) items.push({ at: a.check_in_at, icon: 'check', title: a.checked_in_by ? `Checked in by ${people.data?.find((u) => u.id === a.checked_in_by)?.full_name ?? 'the office'} (missed check-in)` : 'Checked in', lat: a.check_in_lat, lng: a.check_in_lng });
  for (const e of ev.data ?? []) {
    const j = e.jobs;
    items.push({ at: e.at, icon: e.status === 'reached_site' ? 'pin' : e.status === 'completed' ? 'wrench' : 'brief',
      title: `${STATUS_LABEL[e.status]} · ${j?.customer_name ?? 'Job'}${j ? ` #${j.job_no}` : ''}`,
      sub: e.status === 'completed' && j?.work_done?.length ? j.work_done.join(' · ') : j?.address ?? undefined, lat: e.lat, lng: e.lng });
  }
  for (const x of exp.data ?? []) items.push({ at: x.created_at, icon: CATEGORY[x.category].icon, title: `${CATEGORY[x.category].label} ${formatINR(x.amount_paise)}`, sub: [x.vendor, x.note].filter(Boolean).join(' · ') || undefined });
  for (const s of stats.stops) items.push({ at: s.from, icon: 'clock', title: `Stayed ${s.minutes} min`, sub: `${fmtTime(s.from)} – ${fmtTime(s.to)}`, lat: s.lat, lng: s.lng });
  if (a?.check_out_at) items.push({ at: a.check_out_at, icon: 'logout', title: a.checked_out_by ? `Checked out by ${people.data?.find((u) => u.id === a.checked_out_by)?.full_name ?? 'the office'} (missed check-out)` : 'Checked out', sub: a.cash_in_hand_paise != null ? `Cash in hand ${formatINR(a.cash_in_hand_paise)}` : undefined, lat: a.check_out_lat, lng: a.check_out_lng });
  items.sort((x, y) => x.at.localeCompare(y.at));

  const pins: MapPin[] = [];
  if (a && a.check_in_lat != null && a.check_in_lng != null) pins.push({ lat: a.check_in_lat, lng: a.check_in_lng, label: 'Check-in', time: fmtTime(a.check_in_at), kind: 'in' });
  for (const e of ev.data ?? []) if (e.lat != null && e.lng != null) pins.push({ lat: e.lat, lng: e.lng, label: `${STATUS_LABEL[e.status]}: ${e.jobs?.customer_name ?? ''}`, time: fmtTime(e.at), kind: 'job' });
  for (const s of stats.stops) pins.push({ lat: s.lat, lng: s.lng, label: `Stayed ${s.minutes} min`, time: `${fmtTime(s.from)} – ${fmtTime(s.to)}`, kind: 'stop' });
  if (a?.check_out_at && a.check_out_lat != null && a.check_out_lng != null) pins.push({ lat: a.check_out_lat, lng: a.check_out_lng, label: 'Check-out', time: fmtTime(a.check_out_at), kind: 'out' });

  const loading = sum.isLoading || att.isLoading || pts.isLoading || ev.isLoading;
  const err = sum.error ?? att.error ?? pts.error ?? ev.error;
  const s = sum.data;
  return (
    <Screen back title={person?.full_name ?? 'Day'} contentStyle={{ maxWidth: 900 }}
      refreshControl={<RefreshControl refreshing={false} onRefresh={() => { sum.refetch(); att.refetch(); pts.refetch(); ev.refetch(); exp.refetch(); act.refetch(); }} />}>
      <T v="title" accessibilityRole="header">{fmtLongDay(new Date(`${day}T12:00:00+05:30`))}</T>
      {loading ? <Skeleton h={300} /> : err ? <ErrorBox message={toAppError(err).message} onRetry={() => { sum.refetch(); att.refetch(); pts.refetch(); ev.refetch(); }} /> : (
        <>
          {!a ? <Notice icon="cal" text="Did not check in on this day." /> : null}
          {a?.check_out_at ? <ReopenDay a={a} name={person?.full_name ?? 'They'} /> : null}
          {person && person.role !== 'main_admin' ? <OfficeAttendance userId={id} name={person.full_name} day={day} a={a ?? null} /> : null}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <Mini label="Hours" value={a ? hours(a.check_in_at, a.check_out_at) : '–'} />
            <Mini label="Billed" value={formatINR(s?.collection_paise ?? 0)} />
            <Mini label="Incentive" value={formatINR(incentiveFor(s?.collection_paise ?? 0))} accent />
            <Mini label="Expenses" value={formatINR(s?.expenses_paise ?? 0)} />
            <Mini label="Cash in hand" value={a?.cash_in_hand_paise != null ? formatINR(a.cash_in_hand_paise) : '–'} />
            <Mini label="Distance" value={`${(stats.distanceM / 1000).toFixed(1)} km`} />
          </View>
          <RouteMap route={route} pins={pins} />
          <T v="small">{route.length} route points · tap a pin to see the time. Points are recorded only between check-in and check-out while GPS is on.</T>
          <Card pad={18}>
            <T v="heading">What happened</T>
            {items.length ? items.map((it, i) => (
              <View key={i} style={{ flexDirection: 'row', gap: 12, paddingVertical: 8 }}>
                <T v="small" style={{ width: 66, fontFamily: fonts.bodyBold }}>{fmtTime(it.at)}</T>
                <View style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}><Icon name={it.icon} size={16} /></View>
                <View style={{ flex: 1 }}>
                  <T v="bodyBold">{it.title}</T>
                  {it.sub ? <T v="small">{it.sub}</T> : null}
                  {it.lat != null && it.lng != null ? (
                    <T v="small" accessibilityRole="link" onPress={() => Linking.openURL(mapsLink(it.lat!, it.lng!))} style={{ textDecorationLine: 'underline' }}>Open location</T>
                  ) : null}
                </View>
              </View>
            )) : <T v="muted">Nothing recorded.</T>}
          </Card>
          {me.role === 'main_admin' && act.data?.length ? (
            <Card pad={18}>
              <T v="heading">Every action</T>
              {act.data.slice().reverse().map((r) => (
                <View key={r.id} style={{ flexDirection: 'row', gap: 12, paddingVertical: 6 }}>
                  <T v="small" style={{ width: 66 }}>{fmtTime(r.at)}</T>
                  <T style={{ flex: 1 }}>{activityText(r, names)}</T>
                </View>
              ))}
            </Card>
          ) : null}
        </>
      )}
    </Screen>
  );
}

function hours(inAt: string, outAt: string | null) {
  const m = Math.max(0, Math.round(((outAt ? +new Date(outAt) : Date.now()) - +new Date(inAt)) / 60000));
  return `${Math.floor(m / 60)}h ${m % 60}m${outAt ? '' : ' so far'}`;
}
function Mini({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <View style={{ flexGrow: 1, flexBasis: 120, padding: 14, borderRadius: 16, backgroundColor: accent ? colors.yellow : colors.white, gap: 2 }}>
      <T v="small" style={{ color: accent ? colors.black : colors.grey }}>{label}</T>
      <T style={{ fontFamily: fonts.heading, fontSize: 20 }}>{value}</T>
    </View>
  );
}
