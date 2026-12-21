import { useState } from 'react';
import { Linking, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getDocument, updatePayment } from '@/api/documents';
import { toAppError } from '@/api/errors';
import type { PaymentMode } from '@/api/types';
import { lineAmount } from '@/domain/billing';
import { formatINR, rupeesToPaise } from '@/domain/money';
import { fmtDate } from '@/lib/dates';
import { documentHtml } from '@/pdf/documentHtml';
import { exportPdf } from '@/pdf/exportPdf';
import { savePdfToPhone } from '@/pdf/savePdf';
import { waLink } from '@/lib/whatsapp';
import { useMe } from '@/session/SessionProvider';
import { Notice } from '@/ui/States';
import { colors, fonts } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { Pill } from '@/ui/Pill';
import { Field } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';
import { Segmented } from '@/ui/Segmented';
import { ErrorBox, Skeleton } from '@/ui/States';
import { useToast } from '@/ui/Toast';
import { pdfFromDoc } from '@/features/billing/docFromRow';

const PAY = { unpaid: ['Not paid', colors.dangerBg, colors.danger], partly_paid: ['Part paid', colors.warnBg, colors.warnText], paid: ['Paid', colors.successBg, colors.success] } as const;

export default function BillView() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const me = useMe();
  const canSend = me.role === 'main_admin' || me.role === 'manager';
  const q = useQuery({ queryKey: ['docs', id], queryFn: () => getDocument(id) });
  const [saving, setSaving] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [mode, setMode] = useState<PaymentMode>('cash');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const d = q.data;
  if (!d) return <Screen back title="Bill">{q.error ? <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} /> : <Skeleton h={300} />}</Screen>;

  const share = () => exportPdf(documentHtml(pdfFromDoc(d)), `${d.number} ${d.customer_name}`).catch(() => toast('Could not make the PDF. Try again.', 'error'));
  const waText = () => {
    const kind = d.kind === 'invoice' ? 'invoice' : 'quotation';
    const items = d.lines.map((l) => `• ${l.description}: ${formatINR(lineAmount(l))}`).join('\n');
    const due = d.kind === 'invoice' && d.payment_status !== 'paid' ? `\nBalance to pay: ${formatINR(Math.max(d.total_paise - d.paid_paise, 0))}` : '';
    return `Hello ${d.customer_name},\nYour Fixermax ${kind} ${d.number} (${fmtDate(d.doc_date)}):\n${items}\nTotal: ${formatINR(d.total_paise)}${due}\n\nThank you for choosing Fixermax!\nFixermax · Kazhakuttam, Trivandrum · 8921588369`;
  };
  const wa = waLink(d.customer_phone, waText());
  const whatsapp = () => { if (wa) Linking.openURL(wa).catch(() => toast('WhatsApp is not installed on this phone', 'error')); };
  const save = async () => {
    setSaving(true);
    try {
      const name = await savePdfToPhone(documentHtml(pdfFromDoc(d)), `${d.number} ${d.customer_name}`);
      toast(`Saved ${name}`, 'ok');
    } catch {
      toast('Not saved. Pick a folder such as Downloads and try again.', 'error');
    } finally {
      setSaving(false);
    }
  };
  const savePayment = async () => {
    const paid = rupeesToPaise(amount);
    if (paid === null) { toast('Enter the amount received', 'error'); return; }
    setBusy(true);
    try {
      const total = d.paid_paise + paid;
      await updatePayment(d.id, { paid_paise: total, payment_mode: mode, payment_status: total >= d.total_paise ? 'paid' : 'partly_paid' });
      await qc.invalidateQueries({ queryKey: ['docs'] });
      setSheet(false); setAmount('');
      toast('Payment saved', 'ok');
    } catch (e) {
      toast(toAppError(e).message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const pay = PAY[d.payment_status];
  const balance = Math.max(d.total_paise - d.paid_paise, 0);

  return (
    <Screen back title={d.number} right={d.kind === 'invoice' ? <Pill text={pay[0]} bg={pay[1]} fg={pay[2]} /> : <Pill text="Quotation" />}
      footer={canSend ? <>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="WhatsApp" icon="chat" onPress={whatsapp} disabled={!wa} style={{ flex: 1 }} testID="bill-whatsapp" />
          <Button title="Save to phone" icon="download" kind="secondary" onPress={save} loading={saving} style={{ flex: 1 }} testID="bill-save" />
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Share PDF" icon="share" kind="secondary" size="md" onPress={share} style={{ flex: 1 }} />
          {d.kind === 'invoice' && d.payment_status !== 'paid' ? <Button title="Add payment" kind="dark" size="md" onPress={() => { setAmount(String(balance / 100)); setSheet(true); }} style={{ flex: 1 }} /> : null}
        </View>
      </> : undefined}>
      {!canSend ? <Notice icon="lock" tone="info" text="The office sends bills to customers. Your bill is saved and visible to the office." /> : null}
      {canSend && !wa ? <Notice icon="phone" text="No valid mobile number on this bill, so WhatsApp can't open the chat. Use Share PDF instead." /> : null}
      <Card pad={18}>
        <T v="title">{d.customer_name}</T>
        <T v="muted">{[d.customer_phone, d.customer_address].filter(Boolean).join(' · ')}</T>
        <T v="small">{d.kind === 'invoice' ? 'Invoice' : 'Quotation'} date {fmtDate(d.doc_date)}{d.valid_until ? ` · valid until ${fmtDate(d.valid_until)}` : ''}</T>
      </Card>
      <Card pad={18} style={{ gap: 4 }}>
        {d.lines.map((l, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line }}>
            <View style={{ flex: 1 }}><T v="bodyBold">{l.description}</T><T v="small">{l.qty} × {formatINR(l.ratePaise)} {l.unit ? `· ${l.unit.toLowerCase()}` : ''}</T></View>
            <T v="bodyBold">{formatINR(lineAmount(l))}</T>
          </View>
        ))}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}><T v="muted">Subtotal</T><T>{formatINR(d.subtotal_paise)}</T></View>
        {d.discount_paise ? <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="muted">Discount</T><T>– {formatINR(d.discount_paise)}</T></View> : null}
        {d.gst_percent ? <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="muted">GST {d.gst_percent}%</T><T>{formatINR(d.gst_paise)}</T></View> : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: colors.yellow, borderRadius: 12, padding: 12, marginTop: 8 }}>
          <T v="bodyBold">{d.kind === 'invoice' ? 'Total' : 'Estimated total'}</T>
          <T style={{ fontFamily: fonts.heading, fontSize: 22 }}>{formatINR(d.total_paise)}</T>
        </View>
        {d.kind === 'invoice' && d.paid_paise ? <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}><T v="muted">Paid</T><T>{formatINR(d.paid_paise)} · balance {formatINR(balance)}</T></View> : null}
      </Card>
      <Sheet visible={sheet} onClose={() => setSheet(false)} title="Add payment" footer={<Button title="Save payment" onPress={savePayment} loading={busy} />}>
        <Field label="Amount received (₹)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
        <Segmented value={mode} onChange={setMode} options={[{ key: 'cash', label: 'Cash' }, { key: 'upi', label: 'UPI' }, { key: 'card', label: 'Card' }, { key: 'bank', label: 'Bank' }]} />
      </Sheet>
    </Screen>
  );
}
