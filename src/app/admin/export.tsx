import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { listExpenses } from '@/api/expenses';
import { attendanceRange, monthSummary } from '@/api/attendance';
import { documentsBetween } from '@/api/documents';
import { leadsBetween } from '@/api/leads';
import { jobsCreatedBetween } from '@/api/jobs';
import { listUsers } from '@/api/users';
import { toAppError } from '@/api/errors';
import { can } from '@/domain/roles';
import { rangeFor, RANGE_LABEL, type RangeKey } from '@/lib/ranges';
import { monthLabel } from '@/lib/calendar';
import { useMe } from '@/session/SessionProvider';
import { reportHtml, type Report } from '@/pdf/reportHtml';
import { exportPdf } from '@/pdf/exportPdf';
import { savePdfToPhone } from '@/pdf/savePdf';
import { colors, fonts } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { Card } from '@/ui/Card';
import { T } from '@/ui/Text';
import { Button } from '@/ui/Button';
import { Icon, type IconName } from '@/ui/Icon';
import { Segmented } from '@/ui/Segmented';
import { ErrorBox, Notice } from '@/ui/States';
import { useToast } from '@/ui/Toast';
import { NoAccess } from '@/features/NoAccess';
import { attendanceReport, billsReport, expensesReport, jobsReport, leadsReport, salaryReport } from '@/features/export/reports';

type Kind = 'expenses' | 'salary' | 'attendance' | 'bills' | 'quotes' | 'leads' | 'jobs';
const KINDS: { key: Kind; label: string; icon: IconName; help: string }[] = [
  { key: 'expenses', label: 'Expenses', icon: 'wallet', help: 'Petrol, purchases, other and company purchases' },
  { key: 'salary', label: 'Salary sheet', icon: 'coin', help: 'Days worked, billing, incentive, advances per technician' },
  { key: 'attendance', label: 'Attendance and cash', icon: 'clock', help: 'Check-in, check-out, hours and cash in hand' },
  { key: 'bills', label: 'Bills', icon: 'receipt', help: 'Invoices with paid and balance' },
  { key: 'quotes', label: 'Quotations', icon: 'file', help: 'Quotes sent' },
  { key: 'leads', label: 'Leads', icon: 'list', help: 'Leads added with status and telecaller' },
  { key: 'jobs', label: 'Jobs', icon: 'brief', help: 'Jobs with technician and work done' },
];
const dmy = (d: string) => d.split('-').reverse().join('/');

export default function Export() {
  const me = useMe();
  const toast = useToast();
  const [kind, setKind] = useState<Kind>('expenses');
  const [range, setRange] = useState<RangeKey>('today');
  const [busy, setBusy] = useState<'share' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!can(me, 'view', 'export')) return <NoAccess />;
  const r = rangeFor(kind === 'salary' && (range === 'today' || range === 'yesterday' || range === 'week') ? 'month' : range);
  const period = kind === 'salary' ? monthLabel(r.from.slice(0, 7)) : r.from === r.to ? dmy(r.from) : `${dmy(r.from)} – ${dmy(r.to)}`;

  const build = async (): Promise<Report> => {
    const users = await listUsers();
    const names = Object.fromEntries(users.map((u) => [u.id, u.full_name]));
    switch (kind) {
      case 'expenses': return expensesReport(await listExpenses({ from: r.from, to: r.to }), names, period);
      case 'attendance': return attendanceReport(await attendanceRange(r.from, r.to), names, period);
      case 'bills': return billsReport(await documentsBetween('invoice', r.from, r.to), period);
      case 'quotes': return { ...billsReport(await documentsBetween('quotation', r.from, r.to), period), title: 'Quotations report' };
      case 'leads': return leadsReport(await leadsBetween(r.from, r.to), names, period);
      case 'jobs': return jobsReport(await jobsCreatedBetween(`${r.from}T00:00:00+05:30`, `${r.to}T23:59:59.999+05:30`), names, period);
      case 'salary': {
        const techs = users.filter((u) => u.role === 'technician' && u.active);
        const months = await Promise.all(techs.map(async (t) => ({ name: t.full_name, month: await monthSummary(t.id, r.from) })));
        return salaryReport(months, period);
      }
    }
  };

  const go = async (how: 'share' | 'save') => {
    setError(null);
    setBusy(how);
    try {
      const report = await build();
      const html = reportHtml(report);
      const name = `Fixermax ${report.title} ${period.replace(/\//g, '-')}`;
      if (how === 'save') toast(`Saved ${await savePdfToPhone(html, name)}`, 'ok');
      else await exportPdf(html, name);
    } catch (e) {
      setError(toAppError(e).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen contentStyle={{ maxWidth: 900 }}>
      <T v="display" accessibilityRole="header">Export</T>
      <T v="muted">Reports print on the Fixermax letterhead, the same design as your invoice. Only the main admin can export.</T>
      <View style={{ gap: 8 }}>
        {KINDS.map((k) => {
          const on = kind === k.key;
          return (
            <Pressable key={k.key} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setKind(k.key)}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 16, backgroundColor: on ? colors.black : colors.white }}>
              <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: on ? colors.yellow : colors.bg, alignItems: 'center', justifyContent: 'center' }}><Icon name={k.icon} size={20} /></View>
              <View style={{ flex: 1 }}>
                <T style={{ fontFamily: fonts.bodyBold, color: on ? colors.white : colors.black }}>{k.label}</T>
                <T v="small" style={{ color: on ? '#BDBDBD' : colors.grey }}>{k.help}</T>
              </View>
              {on ? <Icon name="check" size={20} color={colors.yellow} stroke={3} /> : null}
            </Pressable>
          );
        })}
      </View>
      <Card pad={18}>
        <T v="label">Period</T>
        <Segmented value={range} onChange={setRange} options={(kind === 'salary' ? (['month', 'last_month'] as RangeKey[]) : (Object.keys(RANGE_LABEL) as RangeKey[])).map((k) => ({ key: k, label: RANGE_LABEL[k] }))} />
        <T v="bodyBold">{period}</T>
      </Card>
      {kind === 'salary' ? <Notice icon="coin" tone="info" text="The salary sheet covers the whole month: working days, billing, incentive earned and advances to deduct." /> : null}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Button title="Save to phone" icon="download" onPress={() => go('save')} loading={busy === 'save'} disabled={busy !== null} style={{ flex: 1 }} testID="export-save" />
        <Button title="Share PDF" icon="share" kind="secondary" onPress={() => go('share')} loading={busy === 'share'} disabled={busy !== null} style={{ flex: 1 }} />
      </View>
      {error ? <ErrorBox message={error} /> : null}
    </Screen>
  );
}
