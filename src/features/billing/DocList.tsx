import { ExportCustomers } from './ExportCustomers';
import { useMe } from '@/session/SessionProvider';
import { useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { listDocuments } from '@/api/documents';
import { toAppError } from '@/api/errors';
import type { DocKind } from '@/domain/billing';
import { formatINR } from '@/domain/money';
import { fmtDate } from '@/lib/dates';
import { colors } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Pill } from '@/ui/Pill';
import { Field } from '@/ui/Field';
import { Button } from '@/ui/Button';
import { Empty, ErrorBox, Skeleton } from '@/ui/States';

const PAY = { unpaid: ['Not paid', colors.dangerBg, colors.danger], partly_paid: ['Part paid', colors.warnBg, colors.warnText], paid: ['Paid', colors.successBg, colors.success] } as const;

export function DocList({ kind, title, createdBy, canCreate }: { kind: DocKind; title: string; createdBy?: string; canCreate: boolean }) {
  const me = useMe();
  const [search, setSearch] = useState('');
  const q = useQuery({ queryKey: ['docs', kind, createdBy, search], queryFn: () => listDocuments({ kind, createdBy, search: search.trim() || undefined }) });
  const total = (q.data ?? []).reduce((s, d) => s + d.total_paise, 0);
  return (
    <Screen refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <T v="display" accessibilityRole="header">{title}</T>
        {canCreate ? <Button title={kind === 'invoice' ? 'New invoice' : 'New quote'} icon="plus" size="md" onPress={() => router.push(`/bill/new?kind=${kind}`)} /> : null}
      </View>
      {kind === 'invoice' && me.role === 'main_admin' ? <ExportCustomers /> : null}
      <Field label="Search" value={search} onChangeText={setSearch} placeholder="Customer or number" />
      {q.data?.length ? <T v="small">{q.data.length} shown · {formatINR(total)}</T> : null}
      {q.isLoading ? <><Skeleton h={76} /><Skeleton h={76} /></> : q.error ? <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} /> : !q.data?.length ? (
        <Empty icon={kind === 'invoice' ? 'receipt' : 'file'} title={kind === 'invoice' ? 'No bills yet' : 'No quotations yet'} />
      ) : (
        <View style={{ gap: 10 }}>
          {q.data.map((d) => {
            const p = PAY[d.payment_status];
            return (
              <Pressable key={d.id} accessibilityRole="button" onPress={() => router.push(`/bill/${d.id}`)}>
                <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <T v="bodyBold">{d.customer_name}</T>
                    <T v="small">{d.number} · {fmtDate(d.doc_date)}</T>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 6 }}>
                    <T v="bodyBold">{formatINR(d.total_paise)}</T>
                    {kind === 'invoice' ? <Pill text={p[0]} bg={p[1]} fg={p[2]} /> : null}
                  </View>
                </Card>
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
