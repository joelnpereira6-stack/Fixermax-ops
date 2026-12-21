import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { listRates, saveRate } from '@/api/rates';
import { toAppError } from '@/api/errors';
import type { RateItem } from '@/api/types';
import { can } from '@/domain/roles';
import { formatINR, rupeesToPaise } from '@/domain/money';
import { useMe } from '@/session/SessionProvider';
import { colors } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { Field } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';
import { ErrorBox, Skeleton } from '@/ui/States';
import { useToast } from '@/ui/Toast';
import { NoAccess } from '@/features/NoAccess';

type Edit = { id?: string; name: string; unit: string; rate: string; active: boolean; sort: number };

export default function Rates() {
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['rates', 'all'], queryFn: () => listRates(true) });
  const [e, setE] = useState<Edit | null>(null);
  const [busy, setBusy] = useState(false);
  if (!can(me, 'edit', 'bills') && !can(me, 'edit', 'quotations')) return <NoAccess />;

  const open = (r?: RateItem) => setE(r ? { id: r.id, name: r.name, unit: r.unit, rate: String(r.rate_paise / 100), active: r.active, sort: r.sort } : { name: '', unit: 'Per AC', rate: '', active: true, sort: (q.data?.length ?? 0) + 1 });
  const save = async () => {
    if (!e) return;
    const rate = rupeesToPaise(e.rate);
    if (!e.name.trim() || rate === null) { toast('Enter a name and a rate', 'error'); return; }
    setBusy(true);
    try {
      await saveRate({ id: e.id, name: e.name.trim(), unit: e.unit.trim(), rate_paise: rate, active: e.active, sort: e.sort });
      await qc.invalidateQueries({ queryKey: ['rates'] });
      setE(null);
      toast('Rate saved', 'ok');
    } catch (err) {
      toast(toAppError(err).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T v="display" accessibilityRole="header">Rate list</T>
        <Button title="Add rate" icon="plus" size="md" onPress={() => open()} />
      </View>
      <T v="muted">These prices appear in the bill builder for everyone.</T>
      {q.isLoading ? <Skeleton h={200} /> : q.error ? <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} /> : (
        <Card pad={6} style={{ gap: 0 }}>
          {(q.data ?? []).map((r) => (
            <Pressable key={r.id} accessibilityRole="button" onPress={() => open(r)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, backgroundColor: pressed ? colors.bg : 'transparent', opacity: r.active ? 1 : 0.5 })}>
              <View style={{ flex: 1 }}><T v="bodyBold">{r.name}</T><T v="small">{r.unit}{r.active ? '' : ' · hidden'}</T></View>
              <T v="bodyBold">{formatINR(r.rate_paise)}</T>
            </Pressable>
          ))}
        </Card>
      )}
      <Sheet visible={!!e} onClose={() => setE(null)} title={e?.id ? 'Edit rate' : 'New rate'} footer={<Button title="Save" onPress={save} loading={busy} />}>
        {e ? <>
          <Field label="Item" value={e.name} onChangeText={(v) => setE({ ...e, name: v })} />
          <Field label="Unit" value={e.unit} onChangeText={(v) => setE({ ...e, unit: v })} placeholder="Per AC / Per metre / Per core" />
          <Field label="Rate (₹)" value={e.rate} keyboardType="decimal-pad" onChangeText={(v) => setE({ ...e, rate: v })} />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T v="bodyBold">Show in bill builder</T>
            <Switch value={e.active} onValueChange={(v) => setE({ ...e, active: v })} trackColor={{ true: colors.black, false: '#D6D6D2' }} thumbColor={e.active ? colors.yellow : colors.white} accessibilityLabel="Show in bill builder" />
          </View>
        </> : null}
      </Sheet>
    </Screen>
  );
}
