import { useEffect, useMemo, useState } from 'react';
import { Pressable, Switch, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { listRates } from '@/api/rates';
import { getJob, getMyJob } from '@/api/jobs';
import { getDocument, saveDocument, updateDocument } from '@/api/documents';
import { getLead, listTechnicians } from '@/api/leads';
import { getCustomer } from '@/api/customers';
import { toAppError } from '@/api/errors';
import type { PaymentMode, PaymentStatus } from '@/api/types';
import { lineAmount, totals, type DocKind, type Line } from '@/domain/billing';
import { formatINR, rupeesToPaise } from '@/domain/money';
import { newId } from '@/lib/id';
import { istDate } from '@/lib/dates';
import { documentHtml } from '@/pdf/documentHtml';
import { exportPdf } from '@/pdf/exportPdf';
import { useMe, useSession } from '@/session/SessionProvider';
import { colors, fonts, radius } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Field } from '@/ui/Field';
import { Button } from '@/ui/Button';
import { Icon } from '@/ui/Icon';
import { ErrorBox, Skeleton } from '@/ui/States';
import { Sheet } from '@/ui/Sheet';
import { Segmented } from '@/ui/Segmented';
import { useToast } from '@/ui/Toast';
import { useDraft } from '@/features/tech/useDraft';
import { pdfFromDoc } from './docFromRow';
import { DateField } from '@/ui/DateField';

type Draft = {
  clientKey: string; prefilled: boolean;
  customer: { name: string; phone: string; address: string };
  lines: Line[]; discount: string; gst: boolean; gstPercent: string; notes: string; validUntil: string;
  payStatus: PaymentStatus; payMode: PaymentMode | null; paid: string;
  /** undefined = not chosen yet (use the job's technician) */
  techId?: string | null;
};
const plusDays = (n: number) => istDate(new Date(Date.now() + n * 86400000));
const blank = (): Draft => ({
  clientKey: newId(), prefilled: false, customer: { name: '', phone: '', address: '' }, lines: [], discount: '', gst: false,
  gstPercent: '18', notes: '', validUntil: plusDays(15), payStatus: 'unpaid', payMode: null, paid: '',
});

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  const btn = (icon: 'minus' | 'plus', d: number, a11y: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${a11y} ${label}`} hitSlop={6}
      onPress={() => onChange(Math.max(0.5, Math.round((value + d) * 100) / 100))}
      style={({ pressed }) => ({ width: 32, height: 32, borderRadius: 999, backgroundColor: pressed ? colors.line : colors.white, alignItems: 'center', justifyContent: 'center' })}>
      <Icon name={icon} size={16} />
    </Pressable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: colors.bg, borderRadius: 999, padding: 3 }}>
      {btn('minus', -1, 'Less')}
      <T v="bodyBold" style={{ minWidth: 30, textAlign: 'center' }}>{Number.isInteger(value) ? value : value.toFixed(1)}</T>
      {btn('plus', 1, 'More')}
    </View>
  );
}

export function BillBuilder({ kind, jobId, editId, leadId }: { kind: DocKind; jobId?: string; editId?: string; leadId?: string }) {
  const me = useMe();
  const { onError } = useSession();
  const qc = useQueryClient();
  const toast = useToast();
  const [d, setD, clear] = useDraft<Draft>(editId ? `bill:edit:${editId}` : `bill:${kind}:${jobId ?? (leadId ? `lead:${leadId}` : 'new')}`, useMemo(blank, []));
  const office = me.role === 'main_admin' || me.role === 'manager';
  const techs = useQuery({ queryKey: ['technicians'], queryFn: listTechnicians, enabled: office });
  const existing = useQuery({ queryKey: ['docs', editId], queryFn: () => getDocument(editId!), enabled: !!editId });
  useEffect(() => {
    const e = existing.data;
    if (!e || d.prefilled) return;
    setD((x) => ({
      ...x, prefilled: true, customer: { name: e.customer_name, phone: e.customer_phone ?? '', address: e.customer_address ?? '' },
      lines: e.lines, discount: e.discount_paise ? String(e.discount_paise / 100) : '', gst: e.gst_percent != null, gstPercent: String(e.gst_percent ?? 18),
      notes: e.notes ?? '', validUntil: e.valid_until ?? '', payStatus: e.payment_status, payMode: e.payment_mode, paid: e.paid_paise ? String(e.paid_paise / 100) : '',
      techId: e.technician_id ?? null,
    }));
  }, [existing.data, d.prefilled, setD]);
  const [picker, setPicker] = useState(false);
  const [edit, setEdit] = useState<{ i: number; description: string; rate: string } | null>(null);
  const [custom, setCustom] = useState<{ open: boolean; description: string; unit: string; rate: string; qty: string }>({ open: false, description: '', unit: '', rate: '', qty: '1' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rates = useQuery({ queryKey: ['rates'], queryFn: () => listRates() });
  const job = useQuery({ queryKey: ['job', jobId], queryFn: () => (me.role === 'technician' ? getMyJob(jobId!) : getJob(jobId!)), enabled: !!jobId });

  const fromLead = useQuery({
    queryKey: ['bill-lead', leadId], enabled: !!leadId && !jobId,
    queryFn: async () => {
      const l = await getLead(leadId!);
      const c = l.customer_id ? await getCustomer(l.customer_id).catch(() => null) : null;
      return { name: c?.name && !/^unknown$/i.test(c.name) ? c.name : l.name, phone: l.phone, address: [c?.address, c?.area ?? l.area].filter(Boolean).join(', ') };
    },
  });
  useEffect(() => {
    const c = fromLead.data;
    if (c && !d.prefilled) setD((x) => ({ ...x, prefilled: true, customer: { name: /^unknown$/i.test(c.name) ? '' : c.name, phone: c.phone, address: c.address } }));
  }, [fromLead.data, d.prefilled, setD]);
  useEffect(() => {
    const j = job.data;
    if (j && !d.prefilled) setD((x) => ({ ...x, prefilled: true, customer: { name: j.customer_name, phone: j.customer_phone, address: j.address ?? '' } }));
  }, [job.data, d.prefilled, setD]);

  const t = totals(d.lines, rupeesToPaise(d.discount) ?? 0, d.gst ? Number(d.gstPercent) || 0 : null);
  const setLine = (i: number, patch: Partial<Line>) => setD((x) => ({ ...x, lines: x.lines.map((l, j) => (j === i ? { ...l, ...patch } : l)) }));
  const addLine = (l: Line) => setD((x) => {
    const i = x.lines.findIndex((y) => y.description === l.description && y.ratePaise === l.ratePaise);
    if (i >= 0) return { ...x, lines: x.lines.map((y, j) => (j === i ? { ...y, qty: y.qty + l.qty } : y)) };
    return { ...x, lines: [...x.lines, l] };
  });

  const save = async () => {
    setError(null);
    if (!d.customer.name.trim()) { setError('Add the customer name'); return; }
    if (!d.lines.length) { setError('Add at least one item'); return; }
    setBusy(true);
    try {
      const paid = d.payStatus === 'paid' ? t.total : d.payStatus === 'partly_paid' ? rupeesToPaise(d.paid) ?? 0 : 0;
      const fields = {
        customer_name: d.customer.name.trim(), customer_phone: d.customer.phone.trim() || null, customer_address: d.customer.address.trim() || null,
        lines: d.lines, discount_paise: rupeesToPaise(d.discount) ?? 0, gst_percent: d.gst ? Number(d.gstPercent) || 0 : null,
        notes: d.notes.trim() || null, valid_until: kind === 'quotation' ? d.validUntil : null,
        payment_status: kind === 'invoice' ? d.payStatus : 'unpaid', payment_mode: kind === 'invoice' ? d.payMode : null, paid_paise: kind === 'invoice' ? paid : 0,
        ...(office && d.techId !== undefined ? { technician_id: d.techId } : {}),
      } as const;
      const doc = editId ? await updateDocument(editId, fields) : await saveDocument({ kind, job_id: jobId ?? null, client_key: d.clientKey, ...fields });
      clear();
      if (editId) {
        await qc.invalidateQueries({ queryKey: ['docs'] });
        toast('Bill updated', 'ok');
        router.back();
        return;
      }
      await Promise.all([qc.invalidateQueries({ queryKey: ['docs'] }), qc.invalidateQueries({ queryKey: ['jobs'] }), jobId ? qc.invalidateQueries({ queryKey: ['job', jobId] }) : null]);
      toast(office ? 'Bill saved. Send it with WhatsApp below.' : 'Bill saved. The office will send it to the customer.', 'ok');
      router.replace(`/bill/${doc.id}`);
    } catch (e) {
      const err = toAppError(e);
      if (err.code === 'inactive') await onError(e); else setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const preview = () => exportPdf(documentHtml({
    kind, number: kind === 'invoice' ? 'FXM-(new)' : 'FXM-Q-(new)', date: istDate(), validUntil: kind === 'quotation' ? d.validUntil : null,
    customer: d.customer, lines: d.lines, discountPaise: rupeesToPaise(d.discount) ?? 0, gstPercent: d.gst ? Number(d.gstPercent) || 0 : null, notes: d.notes,
  }), 'Preview');

  if ((jobId && job.isLoading) || (editId && !d.prefilled)) return <Screen back title={editId ? 'Edit bill' : 'New invoice'}><Skeleton h={90} /><Skeleton h={240} /></Screen>;

  return (
    <Screen back title={editId ? 'Edit bill' : kind === 'invoice' ? 'New invoice' : 'New quotation'}
      footer={
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T v="muted">{kind === 'invoice' ? 'Total' : 'Estimated total'}</T>
            <T testID="bill-total" style={{ fontFamily: fonts.heading, fontSize: 28 }}>{formatINR(t.total)}</T>
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Preview" icon="file" kind="secondary" onPress={preview} disabled={!d.lines.length} style={{ flex: 1 }} />
            <Button title={editId ? 'Save changes' : kind === 'invoice' ? 'Save bill' : 'Save quote'} icon="check" onPress={save} loading={busy} testID="save-bill" style={{ flex: 1.6 }} />
          </View>
        </View>
      }>
      <Card pad={18}>
        <T v="label">{kind === 'invoice' ? 'Bill to' : 'Quote for'}</T>
        <Field label="Customer name" value={d.customer.name} onChangeText={(v) => setD((x) => ({ ...x, customer: { ...x.customer, name: v } }))} />
        <Field label="Phone" value={d.customer.phone} keyboardType="phone-pad" onChangeText={(v) => setD((x) => ({ ...x, customer: { ...x.customer, phone: v } }))} />
        <Field label="Address" value={d.customer.address} onChangeText={(v) => setD((x) => ({ ...x, customer: { ...x.customer, address: v } }))} />
      </Card>

      {office && kind === 'invoice' ? (
        <Card pad={18}>
          <T v="label">Work done by</T>
          <T v="small">The bill counts for this technician's collection and incentive on the bill date.</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[{ id: null as string | null, full_name: 'No technician' }, ...(techs.data ?? [])].map((t) => {
              const chosen = d.techId === undefined ? job.data?.technician_id ?? null : d.techId;
              const on = chosen === t.id;
              return (
                <Pressable key={t.id ?? 'none'} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setD((x) => ({ ...x, techId: t.id }))}
                  style={{ height: 40, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: on ? colors.black : colors.bg }}>
                  <T style={{ fontFamily: fonts.bodyBold, fontSize: 14, color: on ? colors.white : colors.black }}>{t.full_name}</T>
                </Pressable>
              );
            })}
          </View>
        </Card>
      ) : null}

      <Card pad={18} style={{ gap: 6 }}>
        <T v="label">Items</T>
        {d.lines.map((l, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line }}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Change price of ${l.description}, now ${formatINR(l.ratePaise)}`} testID={`edit-line-${i}`}
              onPress={() => setEdit({ i, description: l.description, rate: String(l.ratePaise / 100) })} style={{ flex: 1, gap: 2 }}>
              <T v="bodyBold">{l.description}</T>
              <T v="small">{formatINR(l.ratePaise)} {l.unit ? `· ${l.unit.toLowerCase()}` : ''} · <T v="small" style={{ textDecorationLine: 'underline' }}>change price</T></T>
            </Pressable>
            <Stepper label={l.description} value={l.qty} onChange={(q) => setLine(i, { qty: q })} />
            <T v="bodyBold" style={{ width: 78, textAlign: 'right' }}>{formatINR(lineAmount(l))}</T>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${l.description}`} hitSlop={8} onPress={() => setD((x) => ({ ...x, lines: x.lines.filter((_, j) => j !== i) }))}>
              <Icon name="x" size={18} color={colors.grey} />
            </Pressable>
          </View>
        ))}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
          <Pressable accessibilityRole="button" onPress={() => setPicker(true)} style={{ flex: 1, height: 46, borderRadius: radius.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.lightGrey, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 }}>
            <Icon name="plus" size={18} /><T v="bodyBold">Add from rate list</T>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => setCustom((c) => ({ ...c, open: true }))} style={{ height: 46, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}>
            <T v="bodyBold">Other item</T>
          </Pressable>
        </View>
      </Card>

      <Card pad={18}>
        <Field label="Discount (₹)" value={d.discount} keyboardType="decimal-pad" placeholder="0" onChangeText={(v) => setD((x) => ({ ...x, discount: v }))} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T v="bodyBold">Add GST</T>
          <Switch value={d.gst} onValueChange={(v) => setD((x) => ({ ...x, gst: v }))} trackColor={{ true: colors.black, false: '#D6D6D2' }} thumbColor={d.gst ? colors.yellow : colors.white} accessibilityLabel="Add GST" />
        </View>
        {d.gst ? <Field label="GST %" value={d.gstPercent} keyboardType="decimal-pad" onChangeText={(v) => setD((x) => ({ ...x, gstPercent: v }))} /> : null}
        <View style={{ gap: 4 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="muted">Subtotal</T><T>{formatINR(t.subtotal)}</T></View>
          {t.discount ? <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="muted">Discount</T><T>– {formatINR(t.discount)}</T></View> : null}
          {d.gst ? <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="muted">GST {d.gstPercent}%</T><T>{formatINR(t.gst)}</T></View> : null}
        </View>
      </Card>

      {kind === 'invoice' ? (
        <Card pad={18}>
          <T v="label">Payment</T>
          <Segmented value={d.payStatus} onChange={(v) => setD((x) => ({ ...x, payStatus: v }))} options={[{ key: 'unpaid', label: 'Not paid' }, { key: 'paid', label: 'Paid' }, { key: 'partly_paid', label: 'Part paid' }]} />
          {d.payStatus !== 'unpaid' ? (
            <>
              <Segmented value={(d.payMode ?? '') as PaymentMode} onChange={(v) => setD((x) => ({ ...x, payMode: v }))} options={[{ key: 'cash', label: 'Cash' }, { key: 'upi', label: 'UPI' }, { key: 'card', label: 'Card' }, { key: 'bank', label: 'Bank' }]} />
              {d.payStatus === 'partly_paid' ? <Field label="Amount paid (₹)" value={d.paid} keyboardType="decimal-pad" onChangeText={(v) => setD((x) => ({ ...x, paid: v }))} /> : null}
            </>
          ) : null}
        </Card>
      ) : (
        <Card pad={18}><DateField label="Valid until" value={d.validUntil || null} onChange={(v) => setD((x) => ({ ...x, validUntil: v ?? '' }))} optional quick={[{ label: '7 days', days: 7 }, { label: '15 days', days: 15 }, { label: '30 days', days: 30 }]} /></Card>
      )}
      <Field label="Notes (optional)" value={d.notes} multiline onChangeText={(v) => setD((x) => ({ ...x, notes: v }))} />
      {error ? <ErrorBox message={error} onRetry={error.startsWith('Add') ? undefined : save} /> : null}

      <Sheet visible={picker} onClose={() => setPicker(false)} title="Rate list">
        {rates.isLoading ? <Skeleton h={60} /> : (rates.data ?? []).map((r) => (
          <Pressable key={r.id} accessibilityRole="button" onPress={() => { addLine({ description: r.name, unit: r.unit, qty: 1, ratePaise: r.rate_paise }); setPicker(false); }}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.md, backgroundColor: pressed ? colors.line : colors.bg })}>
            <View style={{ flex: 1 }}><T v="bodyBold">{r.name}</T><T v="small">{r.unit}</T></View>
            <T v="bodyBold">{formatINR(r.rate_paise)}</T>
          </Pressable>
        ))}
      </Sheet>
      <Sheet visible={!!edit} onClose={() => setEdit(null)} title="Change price"
        footer={<Button title="Save" testID="save-line" onPress={() => {
          if (!edit) return;
          const rate = rupeesToPaise(edit.rate);
          if (!edit.description.trim() || rate === null) { toast('Fill in the item and price', 'error'); return; }
          setLine(edit.i, { description: edit.description.trim(), ratePaise: rate });
          setEdit(null);
        }} />}>
        {edit ? <>
          <T v="muted">Changes the price on this bill only. The rate list stays the same.</T>
          <Field label="Item" value={edit.description} onChangeText={(v) => setEdit({ ...edit, description: v })} />
          <Field label="Price (₹)" value={edit.rate} keyboardType="decimal-pad" onChangeText={(v) => setEdit({ ...edit, rate: v })} testID="line-rate" />
        </> : null}
      </Sheet>
      <Sheet visible={custom.open} onClose={() => setCustom((c) => ({ ...c, open: false }))} title="Other item"
        footer={<Button title="Add item" onPress={() => {
          const rate = rupeesToPaise(custom.rate); const q = Number(custom.qty);
          if (!custom.description.trim() || rate === null || !(q > 0)) { toast('Fill in the item, rate and quantity', 'error'); return; }
          addLine({ description: custom.description.trim(), unit: custom.unit.trim(), qty: q, ratePaise: rate });
          setCustom({ open: false, description: '', unit: '', rate: '', qty: '1' });
        }} />}>
        <Field label="Item" value={custom.description} onChangeText={(v) => setCustom((c) => ({ ...c, description: v }))} />
        <Field label="Unit (e.g. Per metre)" value={custom.unit} onChangeText={(v) => setCustom((c) => ({ ...c, unit: v }))} />
        <Field label="Rate (₹)" value={custom.rate} keyboardType="decimal-pad" onChangeText={(v) => setCustom((c) => ({ ...c, rate: v }))} />
        <Field label="Quantity" value={custom.qty} keyboardType="decimal-pad" onChangeText={(v) => setCustom((c) => ({ ...c, qty: v }))} />
      </Sheet>
    </Screen>
  );
}
