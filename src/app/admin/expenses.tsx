import { useState } from 'react';
import { Image, Linking, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { listExpenses } from '@/api/expenses';
import { removeRecord } from '@/api/documents';
import { ConfirmSheet } from '@/ui/ConfirmSheet';
import { listStaff } from '@/api/users';
import { photosFor } from '@/api/photos';
import { toAppError } from '@/api/errors';
import type { Expense, ExpenseCategory } from '@/api/types';
import { can } from '@/domain/roles';
import { formatINR } from '@/domain/money';
import { fmtDay, fmtTime } from '@/lib/dates';
import { rangeFor, RANGE_LABEL, type RangeKey } from '@/lib/ranges';
import { useMe } from '@/session/SessionProvider';
import { colors, fonts } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Button, IconButton } from '@/ui/Button';
import { EditExpenseSheet } from '@/features/expenses/EditExpenseSheet';
import { Icon } from '@/ui/Icon';
import { Segmented } from '@/ui/Segmented';
import { Empty, ErrorBox, Skeleton } from '@/ui/States';
import { useToast } from '@/ui/Toast';
import { NoAccess } from '@/features/NoAccess';
import { useLive } from '@/features/admin/useLive';
import { AddExpenseSheet, CATEGORY } from '@/features/expenses/AddExpenseSheet';

export default function Expenses() {
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const ok = can(me, 'view', 'expenses');
  const [range, setRange] = useState<RangeKey>('today');
  const [who, setWho] = useState<string>('all');
  const [open, setOpen] = useState(false);
  const [del, setDel] = useState<string | null>(null);
  const [editing, setEditing] = useState<Expense | null>(null);
  const r = rangeFor(range);
  const techs = useQuery({ queryKey: ['staff', 'technician'], queryFn: () => listStaff('technician'), enabled: ok });
  const q = useQuery({
    queryKey: ['expenses', 'all', r.from, r.to, who],
    queryFn: () => listExpenses({ from: r.from, to: r.to, userId: who === 'all' || who === 'company' ? null : who, company: who === 'company' }),
    enabled: ok,
  });
  const ids = (q.data ?? []).map((e) => e.id);
  const pics = useQuery({ queryKey: ['expenses', 'photos', ids.join(',')], queryFn: () => photosFor('expenses', ids), enabled: ok && ids.length > 0 });
  useLive(['expenses'], [['expenses']]);
  if (!ok) return <NoAccess />;

  const names = Object.fromEntries((techs.data ?? []).map((t) => [t.id, t.full_name]));
  const list = q.data ?? [];
  const total = list.reduce((s, e) => s + e.amount_paise, 0);
  const byCat = (c: ExpenseCategory) => list.filter((e) => e.category === c).reduce((s, e) => s + e.amount_paise, 0);
  const photosOf = (id: string) => (pics.data ?? []).filter((p) => p.owner_id === id && p.url);
  const days = [...new Set(list.map((e) => e.day))];

  return (
    <Screen contentStyle={{ maxWidth: 1000 }} refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
        <T v="display" accessibilityRole="header">Expenses</T>
        {can(me, 'edit', 'expenses') ? <Button title="Company purchase" icon="cart" size="md" onPress={() => setOpen(true)} testID="company-purchase" /> : null}
      </View>
      <Segmented value={range} onChange={setRange} options={(Object.keys(RANGE_LABEL) as RangeKey[]).map((k) => ({ key: k, label: RANGE_LABEL[k] }))} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {[{ id: 'all', name: 'Everyone' }, { id: 'company', name: 'Company' }, ...(techs.data ?? []).map((t) => ({ id: t.id, name: t.full_name }))].map((p) => {
          const on = who === p.id;
          return (
            <Pressable key={p.id} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => setWho(p.id)}
              style={{ height: 36, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: on ? colors.yellow : colors.white }}>
              <T style={{ fontFamily: fonts.bodyBold, fontSize: 13 }}>{p.name}</T>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <View style={{ flexGrow: 1, flexBasis: 150, padding: 16, borderRadius: 18, backgroundColor: colors.black, gap: 2 }}>
          <T v="small" style={{ color: '#BDBDBD' }}>Total · {r.from === r.to ? fmtDay(r.from) : `${fmtDay(r.from)} – ${fmtDay(r.to)}`}</T>
          <T style={{ fontFamily: fonts.heading, fontSize: 26, color: colors.yellow }}>{formatINR(total)}</T>
          <T v="small" style={{ color: '#BDBDBD' }}>{list.length} entries</T>
        </View>
        {(Object.keys(CATEGORY) as ExpenseCategory[]).map((c) => (
          <View key={c} style={{ flexGrow: 1, flexBasis: 110, padding: 16, borderRadius: 18, backgroundColor: colors.white, gap: 4 }}>
            <Icon name={CATEGORY[c].icon} size={20} />
            <T v="small">{CATEGORY[c].label}</T>
            <T v="bodyBold">{formatINR(byCat(c))}</T>
          </View>
        ))}
      </View>

      {q.isLoading ? <Skeleton h={240} /> : q.error ? <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} /> : !list.length ? (
        <Empty icon="wallet" title="No expenses" text="Expenses added by technicians and company purchases show up here." />
      ) : days.map((d) => (
        <Card key={d} pad={16}>
          <T v="label">{fmtDay(d)} · {formatINR(list.filter((e) => e.day === d).reduce((s, e) => s + e.amount_paise, 0))}</T>
          {list.filter((e) => e.day === d).map((e) => (
            <View key={e.id} style={{ gap: 8, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}><Icon name={CATEGORY[e.category].icon} size={18} /></View>
                <View style={{ flex: 1 }}>
                  <T v="bodyBold">{CATEGORY[e.category].label} · {e.company ? 'Company' : names[e.user_id ?? ''] ?? 'Staff'}</T>
                  <T v="small">{[fmtTime(e.created_at), e.paid_by.toUpperCase(), e.vendor, e.note].filter(Boolean).join(' · ')}</T>
                </View>
                <T v="bodyBold">{formatINR(e.amount_paise)}</T>
                {can(me, 'edit', 'expenses') ? <IconButton icon="file" label="Edit expense" bg={colors.bg} size={34} onPress={() => setEditing(e)} /> : null}
                {me.role === 'main_admin' ? <IconButton icon="x" label="Delete expense" bg={colors.bg} size={34}
                  onPress={() => setDel(e.id)} /> : null}
              </View>
              {photosOf(e.id).length ? (
                <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
                  {photosOf(e.id).map((p) => (
                    <Pressable key={p.id} accessibilityRole="imagebutton" accessibilityLabel="Open bill photo" onPress={() => Linking.openURL(p.url!)}>
                      <Image source={{ uri: p.url }} style={{ width: 72, height: 72, borderRadius: 12, backgroundColor: colors.line }} />
                    </Pressable>
                  ))}
                </ScrollView>
              ) : null}
            </View>
          ))}
        </Card>
      ))}
      <EditExpenseSheet e={editing} onClose={() => setEditing(null)} />
      <ConfirmSheet visible={!!del} onClose={() => setDel(null)} title="Delete this expense?" confirm="Delete expense" danger
        text="It disappears from totals and reports. The activity log keeps a full copy, with who deleted it and when."
        onConfirm={async () => { try { await removeRecord('expenses', del!); await qc.invalidateQueries({ queryKey: ['expenses'] }); toast('Deleted', 'ok'); } catch (err) { toast(toAppError(err).message, 'error'); } }} />
      <AddExpenseSheet visible={open} onClose={() => setOpen(false)} mode={{ kind: 'company' }} />
    </Screen>
  );
}
