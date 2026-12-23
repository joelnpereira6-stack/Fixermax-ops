import { useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { salesReport } from '@/api/edits';
import { toAppError } from '@/api/errors';
import { can } from '@/domain/roles';
import { formatINR } from '@/domain/money';
import { addDays } from '@/lib/calendar';
import { useToday } from '@/lib/useToday';
import { useMe } from '@/session/SessionProvider';
import { colors } from '@/theme/tokens';
import { Button, IconButton } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { DateField } from '@/ui/DateField';
import { Screen } from '@/ui/Screen';
import { Segmented } from '@/ui/Segmented';
import { ErrorBox, Skeleton } from '@/ui/States';
import { T } from '@/ui/Text';
import { useToast } from '@/ui/Toast';
import { StatCard } from '@/features/admin/StatCard';
import { NoAccess } from '@/features/NoAccess';
import { BarChart } from '@/features/reports/BarChart';
import { barsFor, changePct, MODE, monthName, salesPdf } from '@/features/reports/salesReport';
import { reportHtml } from '@/pdf/reportHtml';
import { exportPdf } from '@/pdf/exportPdf';
import { savePdfToPhone } from '@/pdf/savePdf';

type Kind = 'week' | 'month' | 'year' | 'custom';
const lastDay = (ym: string) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
const shiftMonth = (ym: string, n: number) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const dmy = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

/** Sales: today at a glance, daily progress, monthly and yearly charts, breakdowns, PDF on the letterhead. */
export default function Reports() {
  const me = useMe();
  const toast = useToast();
  const today = useToday();
  const [kind, setKind] = useState<Kind>('month');
  const [month, setMonth] = useState(today.slice(0, 7));
  const [year, setYear] = useState(Number(today.slice(0, 4)));
  const [from, setFrom] = useState<string | null>(addDays(today, -29));
  const [to, setTo] = useState<string | null>(today);
  const [busy, setBusy] = useState<null | 'share' | 'save'>(null);
  const ok = can(me, 'view', 'bills');
  const range = kind === 'week' ? { from: addDays(today, -6), to: today }
    : kind === 'month' ? { from: `${month}-01`, to: lastDay(month) }
    : kind === 'year' ? { from: `${year}-01-01`, to: `${year}-12-31` }
    : { from: from ?? today, to: to ?? today };
  const label = kind === 'week' ? 'Last 7 days' : kind === 'month' ? monthName(month) : kind === 'year' ? String(year) : `${dmy(range.from)} – ${dmy(range.to)}`;
  const todayQ = useQuery({ queryKey: ['sales', today, today], queryFn: () => salesReport(today, today), enabled: ok, refetchInterval: 120_000 });
  const q = useQuery({ queryKey: ['sales', range.from, range.to], queryFn: () => salesReport(range.from, range.to), enabled: ok && range.from <= range.to });
  if (!ok) return <NoAccess />;
  const r = q.data;
  const t = todayQ.data?.totals;
  const pct = r ? changePct(r.totals.billed, r.previous.billed) : null;
  const pdf = async (how: 'share' | 'save') => {
    if (!r) return;
    setBusy(how);
    try {
      const html = reportHtml(salesPdf(r, label));
      const name = `Fixermax Sales report ${label.replace(/\//g, '-')}`;
      if (how === 'save') toast(`Saved ${await savePdfToPhone(html, name)}`, 'ok');
      else await exportPdf(html, name);
    } catch (e) {
      toast(toAppError(e).message, 'error');
    } finally {
      setBusy(null);
    }
  };
  const row = (left: string, mid: string, right: string, key: string) => (
    <View key={key} style={{ flexDirection: 'row', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.line }}>
      <T v="bodyBold" style={{ flex: 1 }} numberOfLines={1}>{left}</T><T v="small" style={{ width: 70, textAlign: 'right' }}>{mid}</T><T v="bodyBold" style={{ width: 110, textAlign: 'right' }}>{right}</T>
    </View>
  );

  return (
    <Screen contentStyle={{ maxWidth: 1000 }} refreshControl={<RefreshControl refreshing={false} onRefresh={() => { q.refetch(); todayQ.refetch(); }} />}>
      <T v="display" accessibilityRole="header">Sales</T>
      <T v="label">Today</T>
      {t ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <StatCard accent label="Billed today" value={formatINR(t.billed)} sub={`${t.bills} bill${t.bills === 1 ? '' : 's'}`} />
          <StatCard label="Collected today" value={formatINR(t.collected)} />
          <StatCard label="Pending today" value={formatINR(t.pending)} />
        </View>
      ) : <Skeleton h={90} />}

      <Segmented value={kind} onChange={setKind} options={[{ key: 'week', label: '7 days' }, { key: 'month', label: 'Month' }, { key: 'year', label: 'Year' }, { key: 'custom', label: 'Custom' }]} />
      {kind === 'month' || kind === 'year' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <IconButton icon="back" label={kind === 'month' ? 'Previous month' : 'Previous year'} bg={colors.white} size={42} onPress={() => (kind === 'month' ? setMonth(shiftMonth(month, -1)) : setYear(year - 1))} />
          <T v="title">{label}</T>
          <IconButton icon="chev" label={kind === 'month' ? 'Next month' : 'Next year'} bg={colors.white} size={42} onPress={() => (kind === 'month' ? setMonth(shiftMonth(month, 1)) : setYear(year + 1))} />
        </View>
      ) : kind === 'custom' ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><DateField label="From" value={from} onChange={setFrom} max={to ?? undefined} testID="report-from" /></View>
          <View style={{ flex: 1 }}><DateField label="To" value={to} onChange={setTo} min={from ?? undefined} testID="report-to" /></View>
        </View>
      ) : <T v="title">{label}</T>}

      {q.isLoading ? <Skeleton h={300} /> : q.error ? <ErrorBox message={toAppError(q.error).message} onRetry={() => q.refetch()} /> : r ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            <StatCard accent label="Billed" value={formatINR(r.totals.billed)} sub={pct ? `${pct} vs the period before` : undefined} />
            <StatCard label="Collected" value={formatINR(r.totals.collected)} />
            <StatCard label="Pending" value={formatINR(r.totals.pending)} sub={`${r.totals.unpaid_bills} not fully paid`} />
            <StatCard label="Bills" value={String(r.totals.bills)} sub={`Average ${formatINR(r.totals.avg)}`} />
            <StatCard label="Customers" value={String(r.totals.customers)} />
            <StatCard label="Quotations" value={String(r.quotations.count)} sub={formatINR(r.quotations.amount)} />
          </View>
          <Card pad={18}>
            <T v="label">{r.by_day ? 'Daily progress' : 'Month by month'}</T>
            <BarChart bars={barsFor(r)} />
          </Card>
          <Card pad={18}>
            <T v="label">By technician</T>
            {r.by_tech.length ? r.by_tech.map((x) => row(x.name, `${x.bills} bills`, formatINR(x.billed), x.name)) : <T v="muted">No bills in this period</T>}
          </Card>
          <Card pad={18}>
            <T v="label">Top services</T>
            {r.by_item.length ? r.by_item.map((x) => row(x.item, `× ${Number(x.qty)}`, formatINR(Number(x.amount)), x.item)) : <T v="muted">No bills in this period</T>}
          </Card>
          <Card pad={18}>
            <T v="label">Payments received</T>
            {r.by_mode.length ? r.by_mode.map((x) => row(MODE[x.mode] ?? x.mode, `${x.bills} bills`, formatINR(x.amount), x.mode)) : <T v="muted">No payments in this period</T>}
          </Card>
          <Card pad={18}>
            <T v="label">Where customers came from</T>
            {r.by_source.length ? r.by_source.map((x) => row(x.source, `${x.bills} bills`, formatINR(x.billed), x.source)) : <T v="muted">No bills in this period</T>}
          </Card>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title="Share PDF" icon="share" kind="secondary" onPress={() => pdf('share')} loading={busy === 'share'} disabled={busy !== null} style={{ flex: 1 }} testID="sales-share" />
            <Button title="Save to phone" icon="download" onPress={() => pdf('save')} loading={busy === 'save'} disabled={busy !== null} style={{ flex: 1 }} testID="sales-save" />
          </View>
          <T v="small">Bill dates are used. Deleted bills are not counted. Collected is what was marked paid on the bills.</T>
        </>
      ) : null}
    </Screen>
  );
}
