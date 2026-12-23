import { useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { deleteRate, importRates, listRates, saveRate, swapRates } from '@/api/rates';
import { parseRates } from '@/domain/parseRates';
import { ConfirmSheet } from '@/ui/ConfirmSheet';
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
  const [del, setDel] = useState(false);
  const [bulk, setBulk] = useState<{ text: string; hide: boolean } | null>(null);
  const admin = me.role === 'main_admin';
  const parsed = parseRates(bulk?.text ?? '');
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

  const remove = async () => {
    if (!e?.id) return;
    try {
      await deleteRate(e.id);
      await qc.invalidateQueries({ queryKey: ['rates'] });
      setDel(false);
      setE(null);
      toast('Rate deleted', 'ok');
    } catch (err) {
      toast(toAppError(err).message, 'error');
    }
  };
  const move = async (i: number, d: -1 | 1) => {
    const list = q.data ?? [];
    const a = list[i];
    const b = list[i + d];
    if (!a || !b) return;
    try {
      await swapRates(a, b);
      await qc.invalidateQueries({ queryKey: ['rates'] });
    } catch (err) {
      toast(toAppError(err).message, 'error');
    }
  };
  const doImport = async () => {
    if (!bulk) return;
    if (!parsed.rates.length) { toast('Paste at least one item with a price', 'error'); return; }
    setBusy(true);
    try {
      const r = await importRates(parsed.rates, bulk.hide);
      await qc.invalidateQueries({ queryKey: ['rates'] });
      setBulk(null);
      toast(`Price list updated: ${r.updated} changed, ${r.added} new${r.hidden ? `, ${r.hidden} hidden` : ''}`, 'ok');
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
      <T v="muted">These prices appear in the bill builder for everyone. Tap an item to edit it.</T>
      {admin ? <Button title="Update the whole price list" icon="file" kind="secondary" size="md" onPress={() => setBulk({ text: '', hide: false })} testID="bulk-rates" /> : null}
      {q.isLoading ? <Skeleton h={200} /> : q.error ? <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} /> : (
        <Card pad={6} style={{ gap: 0 }}>
          {(q.data ?? []).map((r, i, list) => (
            <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${r.name}`} onPress={() => open(r)} style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, backgroundColor: pressed ? colors.bg : 'transparent', opacity: r.active ? 1 : 0.5 })}>
                <View style={{ flex: 1 }}><T v="bodyBold">{r.name}</T><T v="small">{r.unit}{r.active ? '' : ' · hidden'}</T></View>
                <T v="bodyBold">{formatINR(r.rate_paise)}</T>
              </Pressable>
              {admin ? (
                <View style={{ gap: 2 }}>
                  {([[-1, 'Move up', '↑'], [1, 'Move down', '↓']] as const).map(([d, label, arrow]) => (
                    <Pressable key={d} accessibilityRole="button" accessibilityLabel={`${label} ${r.name}`} disabled={!list[i + d]} onPress={() => move(i, d)} hitSlop={4}
                      style={({ pressed }) => ({ width: 34, height: 26, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? colors.line : colors.bg, opacity: list[i + d] ? 1 : 0.3 })}>
                      <T v="bodyBold">{arrow}</T>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          ))}
        </Card>
      )}
      <Sheet visible={!!e} onClose={() => setE(null)} title={e?.id ? 'Edit rate' : 'New rate'} footer={<View style={{ flexDirection: 'row', gap: 10 }}>
        {admin && e?.id ? <Button title="Delete" icon="x" kind="secondary" onPress={() => setDel(true)} style={{ flex: 1 }} testID="delete-rate" /> : null}
        <Button title="Save" onPress={save} loading={busy} style={{ flex: 1 }} />
      </View>}>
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
      <ConfirmSheet visible={del} onClose={() => setDel(false)} danger title="Delete this rate?" confirm="Delete"
        text={`${e?.name ?? ''} will be removed from the rate list. Bills already made keep their lines. If you may use it again, turn off "Show in bill builder" instead.`} onConfirm={remove} />
      <Sheet visible={!!bulk} onClose={() => setBulk(null)} title="Update price list"
        footer={<Button title={parsed.rates.length ? `Update ${parsed.rates.length} items` : 'Update'} onPress={doImport} loading={busy} testID="save-bulk" />}>
        {bulk ? <>
          <T v="muted">Paste the new price list, one item per line, from WhatsApp or Excel. For example:{'\n'}AC service, Per AC, 800{'\n'}Copper pipe 5/8 + 3/8 – ₹2,200 per metre</T>
          <T v="small">Items with the same name get the new price. New items are added. The order follows your list.</T>
          <Field label="Price list" value={bulk.text} onChangeText={(v) => setBulk({ ...bulk, text: v })} multiline style={{ minHeight: 160 }} testID="bulk-text" />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <T v="bodyBold" style={{ flex: 1 }}>Hide items that are not in this list</T>
            <Switch value={bulk.hide} onValueChange={(v) => setBulk({ ...bulk, hide: v })} trackColor={{ true: colors.black, false: '#D6D6D2' }} thumbColor={bulk.hide ? colors.yellow : colors.white} accessibilityLabel="Hide items that are not in this list" />
          </View>
          {parsed.errors.length ? <ErrorBox message={`${parsed.errors.length} line(s) skipped: ${parsed.errors.slice(0, 3).join('; ')}`} /> : null}
          {parsed.rates.length ? (
            <Card pad={10} style={{ gap: 0 }}>
              <T v="label">Preview</T>
              {parsed.rates.slice(0, 30).map((x, i) => (
                <View key={`${x.name}-${i}`} style={{ flexDirection: 'row', gap: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: colors.line }}>
                  <View style={{ flex: 1 }}><T v="bodyBold">{x.name}</T><T v="small">{x.unit}</T></View>
                  <T v="bodyBold">{formatINR(x.rate_paise)}</T>
                </View>
              ))}
              {parsed.rates.length > 30 ? <T v="small">…and {parsed.rates.length - 30} more</T> : null}
            </Card>
          ) : null}
        </> : null}
      </Sheet>
    </Screen>
  );
}
