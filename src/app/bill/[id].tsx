import { useState } from 'react';
import { Linking, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { getDocument, removeRecord, updateDocument, updatePayment } from '@/api/documents';
import { listTechnicians } from '@/api/leads';
import { sendPdfOnWhatsApp } from '@/pdf/sendPdf';
import { router } from 'expo-router';
import { Pressable } from 'react-native';
import { ConfirmSheet } from '@/ui/ConfirmSheet';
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

const ROLE: Record<string, string> = { main_admin: 'Admin', manager: 'Manager', technician: 'Technician', telecaller: 'Telecaller' };
const PAY = { unpaid: ['Not paid', colors.dangerBg, colors.danger], partly_paid: ['Part paid', colors.warnBg, colors.warnText], paid: ['Paid', colors.successBg, colors.success] } as const;

export default function BillView() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const toast = useToast();
  const me = useMe();
  const canSend = me.role === 'main_admin' || me.role === 'manager';
  const q = useQuery({ queryKey: ['docs', id], queryFn: () => getDocument(id) });
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);
  const [del, setDel] = useState(false);
  const [techOpen, setTechOpen] = useState(false);
  const techs = useQuery({ queryKey: ['technicians'], queryFn: listTechnicians, enabled: canSend && techOpen });
  const [sheet, setSheet] = useState(false);
  const [fix, setFix] = useState(false);
  const [mode, setMode] = useState<PaymentMode>('cash');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const d = q.data;
  if (!d) return <Screen back title="Bill">{q.error ? <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} /> : <Skeleton h={300} />}</Screen>;

  const share = () => exportPdf(documentHtml(pdfFromDoc(d)), `${d.number} ${d.customer_name}`).catch(() => toast('Could not make the PDF. Try again.', 'error'));
  const waText = () => d.kind === 'invoice'
    ? `Hello ${d.customer_name},\nThank you for choosing Fixermax! Your work has been completed successfully. 🙏\nPlease find your invoice ${d.number} dated ${fmtDate(d.doc_date)} attached.\n\nFor any help, call 89215 88369.\n— Fixermax Services, Trivandrum`
    : `Hello ${d.customer_name},\nThank you for your interest in Fixermax! Please find your quotation ${d.number} dated ${fmtDate(d.doc_date)} attached.\n\nTo book, call 89215 88369 or reply here.\n— Fixermax Services, Trivandrum`;
  const wa = waLink(d.customer_phone, waText());
  const whatsapp = async () => {
    setSending(true);
    try {
      const how = await sendPdfOnWhatsApp(documentHtml(pdfFromDoc(d)), `${d.number} ${d.customer_name}`, d.customer_phone, waText());
      if (how === 'share') toast('WhatsApp not found for this number. Pick an app to send the PDF.', 'info');
    } catch {
      toast('Could not make the PDF. Try again.', 'error');
    } finally {
      setSending(false);
    }
  };
  const remove = async () => {
    try { await removeRecord('documents', d.id); await qc.invalidateQueries({ queryKey: ['docs'] }); toast('Deleted. It stays in the activity log.', 'ok'); router.back(); }
    catch (e) { toast(toAppError(e).message, 'error'); }
  };
  const setTech = async (tid: string | null) => {
    try { await updateDocument(d.id, { technician_id: tid }); setTechOpen(false); await qc.invalidateQueries({ queryKey: ['docs'] }); toast('Updated', 'ok'); }
    catch (e) { toast(toAppError(e).message, 'error'); }
  };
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
      const total = fix ? paid : d.paid_paise + paid;
      if (fix && total > d.total_paise) { toast(`More than the bill total (${formatINR(d.total_paise)})`, 'error'); setBusy(false); return; }
      await updatePayment(d.id, { paid_paise: total, payment_mode: mode, payment_status: total >= d.total_paise ? 'paid' : total > 0 ? 'partly_paid' : 'unpaid' });
      await qc.invalidateQueries({ queryKey: ['docs'] });
      setSheet(false); setAmount('');
      toast(fix ? 'Payment corrected' : 'Payment saved', 'ok');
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
          <Button title="WhatsApp" icon="chat" onPress={whatsapp} loading={sending} style={{ flex: 1 }} testID="bill-whatsapp" />
          <Button title="Save to phone" icon="download" kind="secondary" onPress={save} loading={saving} style={{ flex: 1 }} testID="bill-save" />
        </View>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button title="Share PDF" icon="share" kind="secondary" size="md" onPress={share} style={{ flex: 1 }} />
          {d.kind === 'invoice' && d.payment_status !== 'paid' ? <Button title="Add payment" kind="dark" size="md" onPress={() => { setFix(false); setAmount(String(balance / 100)); setSheet(true); }} style={{ flex: 1 }} /> : null}
          {d.kind === 'invoice' && d.paid_paise > 0 ? <Button title="Change payment" kind="secondary" size="md" onPress={() => { setFix(true); setAmount(String(d.paid_paise / 100)); if (d.payment_mode) setMode(d.payment_mode); setSheet(true); }} style={{ flex: 1 }} testID="fix-payment" /> : null}
        </View>
      </> : undefined}>
      {!canSend ? <Notice icon="lock" tone="info" text="The office sends bills to customers. Your bill is saved and visible to the office." /> : null}
      {canSend && !wa ? <Notice icon="phone" text="No valid mobile number on this bill. WhatsApp will ask you to pick the chat." /> : null}
      <Card pad={18}>
        <T v="title">{d.customer_name}</T>
        <T v="muted">{[d.customer_phone, d.customer_address].filter(Boolean).join(' · ')}</T>
        <T v="small">{d.kind === 'invoice' ? 'Invoice' : 'Quotation'} {d.number} · {fmtDate(d.doc_date)}{d.valid_until ? ` · valid until ${fmtDate(d.valid_until)}` : ''}</T>
      </Card>
      <Card pad={16} style={{ gap: 6 }}>
        <T v="small">Made by <T v="small" style={{ fontFamily: fonts.bodyBold, color: colors.black }}>{d.billed_by_name ?? '–'}</T>{d.billed_by_role ? ` (${ROLE[d.billed_by_role] ?? d.billed_by_role})` : ''} · {fmtDate(d.created_at)} {new Date(d.created_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })}</T>
        {d.kind === 'invoice' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <T v="small">Work done by <T v="small" style={{ fontFamily: fonts.bodyBold, color: colors.black }}>{d.technician_name ?? 'No technician'}</T></T>
            {canSend ? <Pressable accessibilityRole="button" onPress={() => setTechOpen((x) => !x)} hitSlop={8}><T v="small" style={{ textDecorationLine: 'underline', color: colors.black }}>Change</T></Pressable> : null}
          </View>
        ) : null}
        {techOpen ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[{ id: null as string | null, full_name: 'No technician' }, ...(techs.data ?? [])].map((t) => (
              <Pressable key={t.id ?? 'none'} onPress={() => setTech(t.id)} accessibilityRole="button"
                style={{ height: 38, paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center', backgroundColor: d.technician_id === t.id ? colors.black : colors.bg }}>
                <T style={{ fontFamily: fonts.bodyBold, fontSize: 13, color: d.technician_id === t.id ? colors.white : colors.black }}>{t.full_name}</T>
              </Pressable>
            ))}
          </View>
        ) : null}
        {canSend ? (
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
            <Button title="Edit" icon="file" kind="secondary" size="md" onPress={() => router.push(`/bill/edit/${d.id}`)} style={{ flex: 1 }} testID="bill-edit" />
            {me.role === 'main_admin' ? <Button title="Delete" icon="x" kind="secondary" size="md" onPress={() => setDel(true)} style={{ flex: 1 }} testID="bill-delete" /> : null}
          </View>
        ) : null}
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
      <ConfirmSheet visible={del} onClose={() => setDel(false)} title={`Delete ${d.number}?`} confirm="Delete bill" danger onConfirm={remove}
        text="It disappears from lists, totals and the technician's collection. The activity log keeps a full copy with who deleted it and when." />
      <Sheet visible={sheet} onClose={() => setSheet(false)} title={fix ? 'Change payment' : 'Add payment'} footer={<Button title="Save payment" onPress={savePayment} loading={busy} testID="save-payment" />}>
        {fix ? <T v="muted">Type the total actually received for this bill. Use 0 if nothing was paid.</T> : null}
        <Field label={fix ? 'Total received (₹)' : 'Amount received (₹)'} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
        <Segmented value={mode} onChange={setMode} options={[{ key: 'cash', label: 'Cash' }, { key: 'upi', label: 'UPI' }, { key: 'card', label: 'Card' }, { key: 'bank', label: 'Bank' }]} />
      </Sheet>
    </Screen>
  );
}
