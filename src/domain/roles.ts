export type Role = 'main_admin' | 'manager' | 'technician' | 'telecaller';
export type Section = 'team' | 'jobs' | 'bills' | 'quotations' | 'leads' | 'expenses' | 'reports';
export type Area = Section | 'users' | 'activity' | 'export';
export type Action = 'view' | 'edit' | 'delete';

export const SECTIONS: Section[] = ['team', 'jobs', 'bills', 'quotations', 'leads', 'expenses'];
export const ROLE_LABEL: Record<Role, string> = {
  main_admin: 'Main admin',
  manager: 'Manager',
  technician: 'Technician',
  telecaller: 'Telecaller',
};

/** Admin-panel permissions. Technician/telecaller own screens are governed by RLS, not this. */
export function can(user: { role: Role; sections: Section[] }, action: Action, area: Area): boolean {
  if (user.role === 'main_admin') return true;
  if (user.role !== 'manager') return false;
  if (action === 'delete') return false;
  if (area === 'users' || area === 'activity' || area === 'export') return false;
  return user.sections.includes(area);
}
