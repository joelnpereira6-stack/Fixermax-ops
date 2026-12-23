import { useEffect, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useToday } from '@/lib/useToday';
import { checkIn, checkOut, daySummary, myAttendanceToday } from '@/api/attendance';
import { listMyJobs } from '@/api/jobs';
import { listExpenses } from '@/api/expenses';
import { toAppError } from '@/api/errors';
import { formatINR, rupeesToPaise } from '@/domain/money';
import { useMe, useSession } from '@/session/SessionProvider';
import { getFix, LocationError, LOCATION_HELP, placeName } from '@/lib/location';
import { fmtLongDay, fmtTime, greeting } from '@/lib/dates';
import { colors, fonts } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Logo } from '@/ui/Logo';
import { Icon } from '@/ui/Icon';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';
import { ErrorBox, Empty, Notice, Skeleton } from '@/ui/States';
import { JobCard } from '@/features/tech/JobCard';
import { IncentiveCard } from '@/features/tech/IncentiveCard';
import { AddExpenseSheet, CATEGORY } from '@/features/expenses/AddExpenseSheet';
import { markPoint, startTracking, stopTracking, watchWhileOpen, flushPoints } from '@/features/tracking/tracker';
import { useToast } from '@/ui/Toast';

export default function Today() {
  const me = useMe();
  const { onError } = useSession();
  const qc = useQueryClient();
  const toast = useToast();
  const today = useToday();
  const [busy, setBusy] = useState<'in' | 'out' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [place, setPlace] = useState('');
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [outOpen, setOutOpen] = useState(false);
  const [cash, setCash] = useState('');
  const [cashError, setCashError] = useState<string | null>(null);
  const att = useQuery({ queryKey: ['attendance', me.id, today], queryFn: () => myAttendanceToday(me.id), refetchInterval: 60_000 });
  const jobs = useQuery({ queryKey: ['jobs', 'mine', me.id], queryFn: () => listMyJobs({ statuses: ['assigned', 'accepted', 'reached_site', 'completed'] }) });
  const day = useQuery({ queryKey: ['day', me.id, today], queryFn: () => daySummary(me.id, today), refetchInterval: 60_000 });
  const exps = useQuery({ queryKey: ['expenses', 'mine', today], queryFn: () => listExpenses({ from: today, to: today, userId: me.id }) });

  const a = att.data;
  const working = !!a && !a.check_out_at;
  // Keep the route going while checked in and the app is open.
  useEffect(() => {
    if (!working) return;
    void watchWhileOpen();
    void flushPoints();
  }, [working]);

  const fail = async (e: unknown, setErr: (m: string) => void) => {
    if (e instanceof LocationError) setErr(LOCATION_HELP[e.code]);
    else { const err = toAppError(e); if (err.code === 'inactive') await onError(e); else setErr(err.message); }
  };

  const doCheckIn = async () => {
    setError(null);
    setBusy('in');
    try {
      const fix = await getFix();
      await checkIn(fix.lat, fix.lng);
      markPoint(fix.lat, fix.lng, 'check_in', fix.accuracy);
      placeName(fix.lat, fix.lng).then(setPlace);
      await qc.invalidateQueries({ queryKey: ['attendance', me.id] });
      toast('Checked in. Have a good day!', 'ok');
      const t = await startTracking().catch(() => ({ background: false }));
      if (!t.background) toast('For your full route, set Location to "Allow all the time" for Fixermax', 'info');
    } catch (e) {
      await fail(e, setError);
    } finally {
      setBusy(null);
    }
  };

  const doCheckOut = async () => {
    setCashError(null);
    const paise = rupeesToPaise(cash.trim() === '' ? '' : cash);
    if (paise === null) { setCashError('Enter the cash you have now (0 if none)'); return; }
    setBusy('out');
    try {
      const fix = await getFix();
      markPoint(fix.lat, fix.lng, 'check_out', fix.accuracy);
      await flushPoints();
      await checkOut(fix.lat, fix.lng, paise);
      await stopTracking();
      await Promise.all([qc.invalidateQueries({ queryKey: ['attendance', me.id] }), qc.invalidateQueries({ queryKey: ['day'] })]);
      setOutOpen(false);
      setCash('');
      toast('Checked out. See you tomorrow!', 'ok');
    } catch (e) {
      await fail(e, (m) => setCashError(m));
    } finally {
      setBusy(null);
    }
  };

  const refreshing = att.isRefetching || jobs.isRefetching || day.isRefetching;
  const expTotal = (exps.data ?? []).reduce((s, e) => s + e.amount_paise, 0);
  return (
    <Screen refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { att.refetch(); jobs.refetch(); day.refetch(); exps.refetch(); }} />}>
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
            disabled={busy !== null} onPress={doCheckIn}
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
              <T v="small">{a.check_out_at && a.cash_in_hand_paise != null ? `Cash in hand: ${formatINR(a.cash_in_hand_paise)}` : place || 'Location saved'}</T>
            </View>
          </View>
          {!a.check_out_at ? <Button title="Check out" kind="secondary" size="md" icon="logout" onPress={() => setOutOpen(true)} testID="check-out" /> : null}
        </View>
      )}
      {error ? <ErrorBox message={error} onRetry={doCheckIn} /> : null}

      {day.data ? <IncentiveCard collectionPaise={day.data.collection_paise} bills={day.data.bills} /> : day.isLoading ? <Skeleton h={200} /> : null}

      <Card pad={18}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <T v="heading">Today's expenses</T>
            <T v="small">{exps.data?.length ? `${exps.data.length} · ${formatINR(expTotal)}` : 'Petrol, purchases and others'}</T>
          </View>
          <Button title="Add" icon="plus" size="md" onPress={() => setExpenseOpen(true)} testID="add-expense" />
        </View>
        {(exps.data ?? []).map((e) => (
          <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 }}>
            <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={CATEGORY[e.category].icon} size={18} />
            </View>
            <View style={{ flex: 1 }}>
              <T v="bodyBold">{CATEGORY[e.category].label}{e.vendor ? ` · ${e.vendor}` : ''}</T>
              {e.note ? <T v="small" numberOfLines={1}>{e.note}</T> : null}
            </View>
            <T v="bodyBold">{formatINR(e.amount_paise)}</T>
          </View>
        ))}
      </Card>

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

      <AddExpenseSheet visible={expenseOpen} onClose={() => setExpenseOpen(false)} mode={{ kind: 'mine', userId: me.id }} />
      <Sheet visible={outOpen} onClose={() => setOutOpen(false)} title="Check out"
        footer={<Button title="Check out" icon="logout" kind="dark" onPress={doCheckOut} loading={busy === 'out'} testID="confirm-check-out" />}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1, padding: 14, borderRadius: 16, backgroundColor: colors.bg, gap: 2 }}>
            <T v="small">Billed today</T><T v="bodyBold">{formatINR(day.data?.collection_paise ?? 0)}</T>
          </View>
          <View style={{ flex: 1, padding: 14, borderRadius: 16, backgroundColor: colors.bg, gap: 2 }}>
            <T v="small">Expenses today</T><T v="bodyBold">{formatINR(expTotal)}</T>
          </View>
        </View>
        <Field label="Cash in hand now (₹)" value={cash} onChangeText={setCash} keyboardType="decimal-pad" placeholder="0 if none" error={cashError} testID="cash-in-hand" />
        <Notice icon="wallet" tone="info" text="Count the cash you are holding (customer payments minus what you spent) and enter it before you check out." />
      </Sheet>
    </Screen>
  );
}
