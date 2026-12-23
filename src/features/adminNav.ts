import { can } from '@/domain/roles';
import type { Profile } from '@/api/types';
import type { NavItem } from '@/ui/AppShell';

/** Admin menu, filtered to what this person may use. */
export function adminNav(me: Pick<Profile, 'role' | 'sections'>): NavItem[] {
  const all: (NavItem & { ok: boolean })[] = [
    { href: '/admin', label: 'Dashboard', icon: 'grid', ok: true },
    { href: '/admin/team', label: 'Team', icon: 'users', ok: can(me, 'view', 'team') },
    { href: '/admin/jobs', label: 'Jobs', icon: 'brief', ok: can(me, 'view', 'jobs') },
    { href: '/admin/bills', label: 'Bills', icon: 'receipt', ok: can(me, 'view', 'bills') },
    { href: '/admin/reports', label: 'Sales reports', icon: 'activity', ok: can(me, 'view', 'bills') },
    { href: '/admin/quotes', label: 'Quotations', icon: 'file', ok: can(me, 'view', 'quotations') },
    { href: '/admin/leads', label: 'Leads', icon: 'list', ok: can(me, 'view', 'leads') },
    { href: '/admin/customers', label: 'Customers', icon: 'users', ok: can(me, 'view', 'leads') || can(me, 'view', 'jobs') || can(me, 'view', 'bills') },
    { href: '/admin/expenses', label: 'Expenses', icon: 'wallet', ok: can(me, 'view', 'expenses') },
    { href: '/admin/rates', label: 'Rate list', icon: 'tag', ok: can(me, 'edit', 'bills') || can(me, 'edit', 'quotations') },
    { href: '/admin/users', label: 'Users', icon: 'user', ok: me.role === 'main_admin' || can(me, 'view', 'team') || can(me, 'view', 'leads') },
    { href: '/admin/activity', label: 'Activity log', icon: 'activity', ok: can(me, 'view', 'activity') },
    { href: '/admin/export', label: 'Export', icon: 'download', ok: can(me, 'view', 'export') },
    // Integrations (Meta leads, Firebase) is hidden for now; the screen stays at /admin/integrations.
    { href: '/admin/integrations', label: 'Integrations', icon: 'refresh', ok: false },
  ];
  return all.filter((n) => n.ok).map(({ ok: _ok, ...n }) => n);
}

/** Phone bar order: the things used most go first; everything else sits under More. */
const PHONE_FIRST = ['/admin', '/admin/jobs', '/admin/users', '/admin/team', '/admin/leads', '/admin/bills'];
const rank = (n: NavItem) => { const i = PHONE_FIRST.indexOf(n.href); return i < 0 ? 99 : i; };

/** Phone bottom bar: up to 4 sections + More. */
export function adminPhoneNav(items: NavItem[]): NavItem[] {
  if (items.length <= 5) return items;
  const bar = [...items].sort((a, b) => rank(a) - rank(b)).slice(0, 4);
  return [...bar, { href: '/admin/more', label: 'More', icon: 'list' }];
}

/** What the More screen lists: every section not already in the phone bar. */
export function adminMoreNav(items: NavItem[]): NavItem[] {
  const bar = new Set(adminPhoneNav(items).map((n) => n.href));
  return items.filter((n) => !bar.has(n.href));
}
