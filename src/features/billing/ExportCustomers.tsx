import { useState } from 'react';
import { View } from 'react-native';
import { billedCustomers } from '@/api/edits';
import { toAppError } from '@/api/errors';
import { customersCsv, numbersText, type ExportKind } from '@/domain/customerExport';
import { addDays } from '@/lib/calendar';
import { istDate } from '@/lib/dates';
import { shareTextFile } from '@/lib/shareFile';
import { Button } from '@/ui/Button';
import { Chip } from '@/ui/Chip';
import { DateField } from '@/ui/DateField';
import { Sheet } from '@/ui/Sheet';
import { T } from '@/ui/Text';
import { useToast } from '@/ui/Toast';

type Period = 'all' | 'year' | 'month' | 'd90' | 'custom';
const KINDS: { key: ExportKind; label: string; sub: string }[] = [
  { key: 'numbers', label: 'Numbers only', sub: 'For marketing (WhatsApp broadcast, SMS)' },
  { key: 'contact', label: 'Name, number, location', sub: 'A clean contact list' },
  { key: 'full', label: 'Full data', sub: 'Everything: address, AC, bills, total, services' },
];

/** Main admin: everyone we have billed (each customer once), as an Excel/CSV file. */
export function ExportCustomers() {
  const toast = useToast();
  const today = istDate();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<ExportKind>('numbers');
  const [period, setPeriod] = useState<Period>('all');
  const [from, setFrom] = useState<string | null>(addDays(today, -30));
  const [to, setTo] = useState<string | null>(today);
  const [busy, setBusy] = useState<null | 'file' | 'text'>(null);
  const range = period === 'all' ? { from: '2000-01-01', to: today } : period === 'year' ? { from: `${today.slice(0, 4)}-01-01`, to: today }
    : period === 'month' ? { from: `${today.slice(0, 7)}-01`, to: today } : period === 'd90' ? { from: addDays(today, -89), to: today } : { from: from ?? today, to: to ?? today };
  const go = async (how: 'file' | 'text') => {
    setBusy(how);
    try {
      const list = await billedCustomers(range.from, range.to);
      if (!list.length) { toast('No billed customers in this period', 'info'); return; }
      const stamp = today.split('-').reverse().join('-');
      if (how === 'text') await shareTextFile(`Fixermax customer numbers ${stamp}.txt`, numbersText(list), 'text/plain');
      else await shareTextFile(`Fixermax billed customers ${KINDS.find((k) => k.key === kind)!.label.replace(/,/g, '')} ${stamp}.csv`, customersCsv(list, kind), 'text/csv');
      toast(`${list.length} customers exported`, 'ok');
    } catch (e) {
      toast(toAppError(e).message, 'error');
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      <Button title="Export customers" icon="download" kind="secondary" size="md" onPress={() => setOpen(true)} testID="export-customers" />
      <Sheet visible={open} onClose={() => setOpen(false)} title="Export billed customers"
        footer={<View style={{ gap: 10 }}>
          <Button title="Excel file (CSV)" icon="download" onPress={() => go('file')} loading={busy === 'file'} disabled={busy !== null} testID="export-csv" />
          {kind === 'numbers' ? <Button title="Numbers as text (one per line)" icon="share" kind="secondary" onPress={() => go('text')} loading={busy === 'text'} disabled={busy !== null} /> : null}
        </View>}>
        <T v="muted">Everyone who has a bill, each customer once. Opens in Excel or Google Sheets.</T>
        <T v="bodyBold" style={{ fontSize: 14 }}>What to export</T>
        {KINDS.map((k) => (
          <View key={k.key} style={{ gap: 2 }}>
            <Chip label={k.label} on={kind === k.key} onPress={() => setKind(k.key)} testID={`export-kind-${k.key}`} />
            <T v="small" style={{ marginLeft: 6 }}>{k.sub}</T>
          </View>
        ))}
        <T v="bodyBold" style={{ fontSize: 14 }}>Billed in</T>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {([['all', 'All time'], ['year', 'This year'], ['month', 'This month'], ['d90', 'Last 90 days'], ['custom', 'Pick dates']] as const).map(([k, l]) => <Chip key={k} label={l} on={period === k} onPress={() => setPeriod(k)} />)}
        </View>
        {period === 'custom' ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><DateField label="From" value={from} onChange={setFrom} max={to ?? undefined} /></View>
            <View style={{ flex: 1 }}><DateField label="To" value={to} onChange={setTo} min={from ?? undefined} /></View>
          </View>
        ) : null}
        <T v="small">Customer data is valuable. Only the main admin can export it, and every export is logged.</T>
      </Sheet>
    </>
  );
}
