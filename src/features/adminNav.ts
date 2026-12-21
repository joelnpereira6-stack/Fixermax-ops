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
    { href: '/admin/quotes', label: 'Quotations', icon: 'file', ok: can(me, 'view', 'quotations') },
    { href: '/admin/leads', label: 'Leads', icon: 'list', ok: can(me, 'view', 'leads') },
    { href: '/admin/rates', label: 'Rate list', icon: 'tag', ok: can(me, 'edit', 'bills') || can(me, 'edit', 'quotations') },
    { href: '/admin/users', label: 'Users', icon: 'user', ok: me.role === 'main_admin' || can(me, 'view', 'team') || can(me, 'view', 'leads') },
    { href: '/admin/activity', label: 'Activity log', icon: 'activity', ok: can(me, 'view', 'activity') },
  ];
  return all.filter((n) => n.ok).map(({ ok: _ok, ...n }) => n);
}

/** Phone bottom bar: up to 4 sections + More. */
export function adminPhoneNav(items: NavItem[]): NavItem[] {
  if (items.length <= 5) return items;
  return [...items.slice(0, 4), { href: '/admin/more', label: 'More', icon: 'list' }];
}
