import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { importLeads } from '@/api/leads';
import { listStaff } from '@/api/users';
import { toAppError } from '@/api/errors';
import { parseTable, splitPasted, type Field as Col } from '@/domain/parseTable';
import { can } from '@/domain/roles';
import { readFileBytes } from '@/lib/readFile';
import { useMe } from '@/session/SessionProvider';
import { colors, fonts } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Field } from '@/ui/Field';
import { Button } from '@/ui/Button';
import { Segmented } from '@/ui/Segmented';
import { ErrorBox, Notice } from '@/ui/States';
import { useToast } from '@/ui/Toast';
import { NoAccess } from '@/features/NoAccess';
import { sheetRows } from '@/features/leads/readSheet';

const COL_LABEL: Record<Col, string> = { name: 'Name', phone: 'Phone', alt_phone: 'Other phone', area: 'Area', address: 'Address', email: 'Email', map_url: 'Map link', notes: 'Notes' };

export default function ImportLeads() {
  const me = useMe();
  const qc = useQueryClient();
  const toast = useToast();
  const callers = useQuery({ queryKey: ['staff', 'telecaller'], queryFn: () => listStaff('telecaller') });
  const [how, setHow] = useState<'file' | 'paste'>('file');
  const [fileRows, setFileRows] = useState<unknown[][] | null>(null);
  const [fileName, setFileName] = useState('');
  const [text, setText] = useState('');
  const [source, setSource] = useState('');
  const [who, setWho] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rows = how === 'file' ? fileRows ?? [] : splitPasted(text);
  const parsed = useMemo(() => parseTable(rows), [rows]);
  if (!can(me, 'edit', 'leads')) return <NoAccess />;

  const pick = async () => {
    setError(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/vnd.ms-excel', 'text/csv', 'text/comma-separated-values', '*/*'],
        copyToCacheDirectory: true, multiple: false,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const f = res.assets[0];
      if (!/\.(xlsx|xls|csv)$/i.test(f.name)) { setError('Choose an Excel (.xlsx, .xls) or .csv file'); return; }
      const r = sheetRows(await readFileBytes(f.uri));
      if (!r.length) { setError('That file looks empty'); return; }
      setFileRows(r);
      setFileName(f.name);
      if (!source) setSource(f.name.replace(/\.(xlsx|xls|csv)$/i, ''));
    } catch {
      setError('Could not read that file. Open it in Excel, save as .xlsx and try again.');
    }
  };

  const save = async () => {
    setError(null);
    if (!parsed.leads.length) { setError(how === 'file' ? 'Choose a file with phone numbers' : 'Paste at least one lead with a phone number'); return; }
    setBusy(true);
    try {
      const n = await importLeads(parsed.leads, who || null, source.trim() || null);
      await qc.invalidateQueries({ queryKey: ['leads'] });
      await qc.invalidateQueries({ queryKey: ['customers'] });
      const skipped = parsed.leads.length - n;
      toast(skipped > 0 ? `${n} leads added · ${skipped} already in leads (noted on them)` : `${n} leads added`, 'ok');
      router.replace('/admin/leads');
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(false);
    }
  };

  const found = (Object.keys(parsed.columns) as Col[]).map((c) => COL_LABEL[c]);
  return (
    <Screen back title="Add leads" contentStyle={{ maxWidth: 900 }} footer={<Button title={parsed.leads.length ? `Add ${parsed.leads.length} leads` : 'Add leads'} onPress={save} loading={busy} testID="import-leads" />}>
      <Segmented value={how} onChange={setHow} options={[{ key: 'file', label: 'Upload Excel / CSV' }, { key: 'paste', label: 'Paste a list' }]} />
      {how === 'file' ? (
        <Card pad={18}>
          <T v="bodyBold">{fileName || 'Your lead sheet'}</T>
          <T v="small">Any layout works. Name, phone, area, address, email, map link and notes columns are found automatically. Only the first sheet is read.</T>
          <Button title={fileName ? 'Choose another file' : 'Choose file'} icon="file" kind={fileName ? 'secondary' : 'primary'} onPress={pick} testID="pick-file" />
        </Card>
      ) : (
        <>
          <T v="muted">Copy rows from Excel or WhatsApp and paste here. One lead per line, e.g. Anil, 98470 12345, Kowdiar</T>
          <Field label="Leads" value={text} onChangeText={setText} multiline style={{ minHeight: 180 }} placeholder={'Anil, 98470 12345, Kowdiar\nMeera Nair\t9847012346\tPattom'} />
        </>
      )}
      {rows.length ? (
        <Notice icon="check" tone={parsed.errors.length ? 'warn' : 'ok'}
          text={`${parsed.leads.length} ready${found.length ? ` · columns found: ${found.join(', ')}` : ''}${parsed.errors.length ? ` · ${parsed.errors.length} skipped (${parsed.errors.slice(0, 3).join('; ')}${parsed.errors.length > 3 ? '…' : ''})` : ''}`} />
      ) : null}
      {parsed.leads.length ? (
        <Card pad={14} style={{ gap: 0 }}>
          <T v="label">Preview</T>
          {parsed.leads.slice(0, 15).map((l) => (
            <View key={l.phone} style={{ flexDirection: 'row', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line }}>
              <View style={{ flex: 1 }}>
                <T v="bodyBold">{l.name}</T>
                <T v="small">{[l.area, l.address, l.email].filter(Boolean).join(' · ') || ' '}</T>
              </View>
              <T style={{ fontFamily: fonts.bodyMedium }}>{l.phone}</T>
            </View>
          ))}
          {parsed.leads.length > 15 ? <T v="small" style={{ paddingTop: 8 }}>…and {parsed.leads.length - 15} more</T> : null}
        </Card>
      ) : null}
      <Field label="Source (optional)" value={source} onChangeText={setSource} placeholder="e.g. Instagram ad, JustDial" />
      <Card pad={18}>
        <T v="bodyBold" style={{ fontSize: 14 }}>Telecaller (optional)</T>
        <T v="small">Leads are shared: every telecaller, the admin and managers see and can call them. Pick someone only if one person should own these.</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(() => {
            const on = who === '';
            return (
              <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setWho('')} testID="who-shared"
                style={{ height: 40, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: on ? colors.black : colors.white, borderWidth: 1.5, borderColor: on ? colors.black : colors.line }}>
                <T style={{ fontFamily: fonts.bodyMedium, color: on ? colors.white : colors.black }}>Everyone (shared)</T>
              </Pressable>
            );
          })()}
          {(callers.data ?? []).map((c) => {
            const on = c.id === who;
            return (
              <Pressable key={c.id} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setWho(on ? '' : c.id)}
                style={{ height: 40, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: on ? colors.black : colors.white, borderWidth: 1.5, borderColor: on ? colors.black : colors.line }}>
                <T style={{ fontFamily: fonts.bodyMedium, color: on ? colors.white : colors.black }}>{c.full_name}</T>
              </Pressable>
            );
          })}
        </View>
      </Card>
      {error ? <ErrorBox message={error} /> : null}
    </Screen>
  );
}
