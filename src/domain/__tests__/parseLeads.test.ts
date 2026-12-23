import { parseLeads, groupLeads } from '../parseLeads';

test('comma lines with +91 and spaces become clean 10-digit leads', () => {
  const r = parseLeads('Anil, +91 98470 12345, Kowdiar\nMeera Nair 9847012346\n\n  ');
  expect(r.leads).toEqual([
    { name: 'Anil', phone: '9847012345', area: 'Kowdiar' },
    { name: 'Meera Nair', phone: '9847012346', area: null },
  ]);
  expect(r.errors).toEqual([]);
});
test('lines without a valid phone are reported, not imported', () => {
  const r = parseLeads('Vishnu, 12345\nRahul 9847012347');
  expect(r.leads).toHaveLength(1);
  expect(r.errors).toEqual(['Line 1: no 10-digit phone number']);
});
test('duplicate phones in the same paste are skipped', () => {
  const r = parseLeads('A 9847012345\nB 9847012345');
  expect(r.leads).toHaveLength(1);
  expect(r.errors).toEqual(['Line 2: same phone as an earlier line']);
});
test('leads are grouped: new (never called, newest first), today, overdue, upcoming, done', () => {
  const L = (id: string, status: string, follow: string | null, received = '2026-12-22T04:00:00Z') => ({ id, status, follow_up_on: follow, received_at: received }) as never;
  const g = groupLeads([
    L('n1', 'new', null, '2026-12-22T03:00:00Z'), L('n2', 'new', null, '2026-12-22T09:51:00Z'), L('o', 'follow_up', '2026-12-20'),
    L('t', 'follow_up', '2026-12-22'), L('u', 'follow_up', '2026-12-25'), L('c', 'converted', null),
  ], '2026-12-22');
  const ids = (x: { id: string }[]) => x.map((y) => y.id);
  expect(ids(g.new)).toEqual(['n2', 'n1']);
  expect(ids(g.today)).toEqual(['t']);
  expect(ids(g.overdue)).toEqual(['o']);
  expect(ids(g.upcoming)).toEqual(['u']);
  expect(ids(g.done)).toEqual(['c']);
});
