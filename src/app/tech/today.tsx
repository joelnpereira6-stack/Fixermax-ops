import { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { checkIn, checkOut, myAttendanceToday } from '@/api/attendance';
import { listJobs } from '@/api/jobs';
import { toAppError } from '@/api/errors';
import { useMe, useSession } from '@/session/SessionProvider';
import { getFix, LocationError, LOCATION_HELP, placeName } from '@/lib/location';
import { fmtLongDay, fmtTime, greeting } from '@/lib/dates';
import { colors, fonts } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { T } from '@/ui/Text';
import { Logo } from '@/ui/Logo';
import { Icon } from '@/ui/Icon';
import { Button } from '@/ui/Button';
import { ErrorBox, Empty, Skeleton } from '@/ui/States';
import { JobCard } from '@/features/tech/JobCard';
import { useToast } from '@/ui/Toast';

export default function Today() {
  const me = useMe();
  const { onError } = useSession();
  const qc = useQueryClient();
  const toast = useToast();
  const [busy, setBusy] = useState<'in' | 'out' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [place, setPlace] = useState('');
  const att = useQuery({ queryKey: ['attendance', me.id], queryFn: () => myAttendanceToday(me.id) });
  const jobs = useQuery({ queryKey: ['jobs', 'mine', me.id], queryFn: () => listJobs({ technicianId: me.id, statuses: ['assigned', 'accepted', 'reached_site', 'completed'] }) });

  const doCheck = async (kind: 'in' | 'out') => {
    setError(null);
    setBusy(kind);
    try {
      const fix = await getFix();
      if (kind === 'in') await checkIn(fix.lat, fix.lng); else await checkOut(fix.lat, fix.lng);
      placeName(fix.lat, fix.lng).then(setPlace);
      await qc.invalidateQueries({ queryKey: ['attendance', me.id] });
      toast(kind === 'in' ? 'Checked in. Have a good day!' : 'Checked out. See you tomorrow!', 'ok');
    } catch (e) {
      if (e instanceof LocationError) setError(LOCATION_HELP[e.code]);
      else { const err = toAppError(e); if (err.code === 'inactive') await onError(e); else setError(err.message); }
    } finally {
      setBusy(null);
    }
  };

  const a = att.data;
  const refreshing = att.isRefetching || jobs.isRefetching;
  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { att.refetch(); jobs.refetch(); }} />}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Logo variant="mark" width={54} />
      </View>
      <View style={{ gap: 4 }}>
        <T v="muted">{fmtLongDay()}</T>
        <T v="display" accessibilityRole="header">{greeting()}, {me.full_name.split(' ')[0]}</T>
      </View>

      {att.isLoading ? <Skeleton h={120} /> : !a ? (
        <View style={{ backgroundColor: colors.black, borderRadius: 28, padding: 24, alignItems: 'center', gap: 18 }}>
          <Pressable testID="check-in" accessibilityRole="button" accessibilityLabel="Check in" accessibilityState={{ busy: busy === 'in' }}
            disabled={busy !== null} onPress={() => doCheck('in')}
            style={({ pressed }) => ({ width: 168, height: 168, borderRadius: 999, borderWidth: 10, borderColor: '#2A2A2A', backgroundColor: colors.yellow, alignItems: 'center', justifyContent: 'center', gap: 6, transform: [{ scale: pressed ? 0.96 : 1 }], opacity: busy ? 0.7 : 1 })}>
            <Icon name="check" size={34} stroke={2.6} />
            <T style={{ fontFamily: fonts.heading, fontSize: 24 }}>{busy === 'in' ? 'Locating…' : 'Check in'}</T>
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon name="pin" size={16} color={colors.yellow} />
            <T v="small" style={{ color: '#D6D6D2' }}>Your time and location are recorded</T>
          </View>
        </View>
      ) : (
        <View style={{ backgroundColor: a.check_out_at ? colors.line : colors.successBg, borderRadius: 16, padding: 14, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 36, height: 36, borderRadius: 999, backgroundColor: a.check_out_at ? colors.grey : colors.success, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="check" size={20} color={colors.white} stroke={2.6} />
            </View>
            <View style={{ flex: 1 }}>
              <T v="bodyBold">{a.check_out_at ? `Checked out at ${fmtTime(a.check_out_at)}` : `Checked in at ${fmtTime(a.check_in_at)}`}</T>
              <T v="small">{place || 'Location saved'}</T>
            </View>
          </View>
          {!a.check_out_at ? <Button title="Check out" kind="secondary" size="md" icon="logout" loading={busy === 'out'} onPress={() => doCheck('out')} /> : null}
        </View>
      )}
      {error ? <ErrorBox message={error} onRetry={() => doCheck(a ? 'out' : 'in')} /> : null}

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <T v="heading">Today's jobs</T>
        {jobs.data ? <T v="small">{jobs.data.length} {jobs.data.length === 1 ? 'job' : 'jobs'}</T> : null}
      </View>
      {jobs.isLoading ? <><Skeleton /><Skeleton /></> : jobs.error ? (
        <ErrorBox message={toAppError(jobs.error).message} onRetry={() => jobs.refetch()} />
      ) : !jobs.data?.length ? (
        <Empty icon="brief" title="No jobs yet" text="New jobs from the office will show up here." />
      ) : (
        <View style={{ gap: 12, opacity: a ? 1 : 0.55 }}>
          {jobs.data.map((j) => <JobCard key={j.id} job={j} showDay onPress={() => router.push(`/tech/jobs/${j.id}`)} />)}
        </View>
      )}
    </Screen>
  );
}
