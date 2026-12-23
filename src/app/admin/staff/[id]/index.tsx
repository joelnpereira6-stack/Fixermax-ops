import { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { addAdvance, deleteAdvance, monthSummary } from '@/api/attendance';
import { listUsers } from '@/api/users';
import { toAppError } from '@/api/errors';
import type { PaymentMode } from '@/api/types';
import { can, ROLE_LABEL } from '@/domain/roles';
import { formatINR, rupeesToPaise } from '@/domain/money';
import { incentiveFor } from '@/domain/incentive';
import { istDate, fmtDay } from '@/lib/dates';
import { monthGrid, monthLabel, shiftMonth } from '@/lib/calendar';
import { useMe } from '@/session/SessionProvider';
import { colors, fonts } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Button, IconButton } from '@/ui/Button';
import { AlertSheet } from '@/features/team/AlertSheet';
import { Field } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';
import { Segmented } from '@/ui/Segmented';
import { ErrorBox, Skeleton } from '@/ui/States';
import { useToast } from '@/ui/Toast';
import { NoAccess } from '@/features/NoAccess';
import { PAID_BY } from '@/features/expenses/AddExpenseSheet';
import { DateField } from '@/ui/DateField';

const WEEK = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function StaffProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const me = useMe();
  const qc = useQueryClient();
  const [alerting, setAlerting] = useState(false);
  const toast = useToast();
  const ok = can(me, 'view', 'team');
  const [month, setMonth] = useState(istDate().slice(0, 7));
  const [advOpen, setAdvOpen] = useState(false);
  const [adv, setAdv] = useState({ amount: '', note: '', paidBy: 'cash' as PaymentMode, day: istDate() });
  const [busy, setBusy] = useState(false);
  const people = useQuery({ queryKey: ['users'], queryFn: listUsers, enabled: ok });
  const q = useQuery({ queryKey: ['month', id, month], queryFn: () => monthSummary(id, `${month}-01`), enabled: ok });
  if (!ok) return <NoAccess />;
  const person = people.data?.find((u) => u.id === id);
  const byDay = new Map((q.data?.days ?? []).map((d) => [d.day, d]));
  const today = istDate();
  const incentiveMonth = (q.data?.days ?? []).reduce((s, d) => s + incentiveFor(d.collection_paise), 0);

  const saveAdvance = async () => {
    const amount = rupeesToPaise(adv.amount);
    if (!amount) { toast('Enter the advance amount', 'error'); return; }
    setBusy(true);
    try {
      await addAdvance({ user_id: id, amount_paise: amount, paid_by: adv.paidBy, note: adv.note.trim() || null, day: adv.day });
      await qc.invalidateQueries({ queryKey: ['month', id] });
      setAdvOpen(false);
      setAdv({ amount: '', note: '', paidBy: 'cash', day: istDate() });
      toast('Advance recorded', 'ok');
    } catch (e) {
      toast(toAppError(e).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const t = q.data?.totals;
  return (
    <Screen back title={person?.full_name ?? 'Team member'} contentStyle={{ maxWidth: 900 }}
      refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}>
      {person ? <T v="muted">{ROLE_LABEL[person.role]} · {person.username}{person.phone ? ` · ${person.phone}` : ''}</T> : null}
      {person && person.id !== me.id && person.role !== 'main_admin' ? (
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <Button title="Alert" icon="bell" size="md" onPress={() => setAlerting(true)} testID="alert-person" />
          <Button title="Today" icon="cal" kind="secondary" size="md" onPress={() => router.push(`/admin/staff/${id}/${today}`)} testID="person-today" />
        </View>
      ) : null}
      {person ? <AlertSheet visible={alerting} onClose={() => setAlerting(false)} userId={person.id} name={person.full_name} /> : null}

      <Card pad={18}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <IconButton icon="back" label="Previous month" onPress={() => setMonth(shiftMonth(month, -1))} bg={colors.bg} size={40} />
          <T v="heading">{monthLabel(month)}</T>
          <IconButton icon="chev" label="Next month" onPress={() => setMonth(shiftMonth(month, 1))} bg={colors.bg} size={40} />
        </View>
        <View style={{ flexDirection: 'row' }}>
          {WEEK.map((w, i) => <T key={i} v="small" style={{ flex: 1, textAlign: 'center', fontFamily: fonts.bodyBold }}>{w}</T>)}
        </View>
        {q.isLoading ? <Skeleton h={240} /> : q.error ? <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} /> : monthGrid(month).map((week, wi) => (
          <View key={wi} style={{ flexDirection: 'row' }}>
            {week.map((d, di) => {
              if (!d) return <View key={di} style={{ flex: 1, height: 56 }} />;
              const info = byDay.get(d);
              const future = d > today;
              return (
                <Pressable key={d} disabled={future} accessibilityRole="button"
                  accessibilityLabel={`${fmtDay(d)}: ${info?.worked ? 'worked' : future ? 'upcoming' : 'not worked'}${info?.collection_paise ? `, billed ${formatINR(info.collection_paise)}` : ''}`}
                  onPress={() => router.push(`/admin/staff/${id}/${d}`)}
                  style={({ pressed }) => ({ flex: 1, height: 56, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: 12,
                    backgroundColor: pressed ? colors.bg : d === today ? '#FFF6D6' : 'transparent' })}>
                  <T style={{ fontFamily: fonts.bodyBold, fontSize: 15, color: future ? '#BDBDBD' : colors.black }}>{Number(d.slice(8))}</T>
                  <View style={{ width: 8, height: 8, borderRadius: 999, backgroundColor: info?.worked ? colors.success : future ? 'transparent' : '#F0C9C4' }} />
                  {info?.advance_paise ? <View style={{ position: 'absolute', top: 4, right: 6, width: 6, height: 6, borderRadius: 999, backgroundColor: colors.yellow }} /> : null}
                </Pressable>
              );
            })}
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
          <Legend color={colors.success} text="Worked" /><Legend color="#F0C9C4" text="Not worked" /><Legend color={colors.yellow} text="Advance given" />
        </View>
      </Card>

      {t ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Stat label="Working days" value={`${t.worked_days}`} sub={`of ${t.days_so_far} days · ${t.days_so_far - t.worked_days} off`} accent />
          <Stat label="Billed" value={formatINR(t.collection_paise)} sub={`${t.jobs_done} jobs done`} />
          <Stat label="Incentive earned" value={formatINR(incentiveMonth)} sub="Daily slabs added up" />
          <Stat label="Advances" value={formatINR(t.advances_paise)} sub={`${q.data?.advances.length ?? 0} given`} />
          <Stat label="Expenses" value={formatINR(t.expenses_paise)} sub="Petrol, purchases, other" />
        </View>
      ) : null}

      <Card pad={18}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <T v="heading">Advances this month</T>
          <Button title="Add advance" icon="plus" size="md" onPress={() => setAdvOpen(true)} testID="add-advance" />
        </View>
        {(q.data?.advances ?? []).length ? q.data!.advances.map((a) => (
          <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line }}>
            <View style={{ flex: 1 }}>
              <T v="bodyBold">{formatINR(a.amount_paise)} · {a.paid_by.toUpperCase()}</T>
              <T v="small">{fmtDay(a.day)}{a.note ? ` · ${a.note}` : ''}{a.given_by ? ` · by ${a.given_by}` : ''}</T>
            </View>
            {me.role === 'main_admin' ? <IconButton icon="x" label="Delete advance" bg={colors.bg} size={36}
              onPress={async () => { try { await deleteAdvance(a.id); await qc.invalidateQueries({ queryKey: ['month', id] }); } catch (e) { toast(toAppError(e).message, 'error'); } }} /> : null}
          </View>
        )) : <T v="muted">No advances this month.</T>}
      </Card>

      <Sheet visible={advOpen} onClose={() => setAdvOpen(false)} title={`Advance to ${person?.full_name ?? ''}`}
        footer={<Button title="Save advance" icon="check" onPress={saveAdvance} loading={busy} />}>
        <Field label="Amount (₹)" value={adv.amount} onChangeText={(v) => setAdv((x) => ({ ...x, amount: v }))} keyboardType="decimal-pad" />
        <Segmented value={adv.paidBy} onChange={(v) => setAdv((x) => ({ ...x, paidBy: v }))} options={PAID_BY} />
        <DateField label="Date" value={adv.day} onChange={(v) => setAdv((x) => ({ ...x, day: v ?? istDate() }))} max={istDate()} />
        <Field label="Note (optional)" value={adv.note} onChangeText={(v) => setAdv((x) => ({ ...x, note: v }))} placeholder="e.g. Festival advance" />
      </Sheet>
    </Screen>
  );
}

function Legend({ color, text }: { color: string; text: string }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><View style={{ width: 8, height: 8, borderRadius: 999, backgroundColor: color }} /><T v="small">{text}</T></View>;
}
function Stat({ label, value, sub, accent }: { label: string; value: string; sub: string; accent?: boolean }) {
  return (
    <View style={{ flexGrow: 1, flexBasis: 150, padding: 16, borderRadius: 18, backgroundColor: accent ? colors.yellow : colors.white, gap: 2 }}>
      <T v="small" style={{ color: accent ? colors.black : colors.grey }}>{label}</T>
      <T style={{ fontFamily: fonts.heading, fontSize: 24 }}>{value}</T>
      <T v="small" style={{ color: accent ? colors.black : colors.grey }}>{sub}</T>
    </View>
  );
}
