// Pure rules for the admin-users function. Self-contained (no app imports) so it deploys as-is.
export type Role = 'main_admin' | 'manager' | 'technician' | 'telecaller';
export type Section = 'team' | 'jobs' | 'bills' | 'quotations' | 'leads' | 'expenses' | 'reports';
export type Op = 'create' | 'reset_password' | 'set_active' | 'update';

const ROLES: Role[] = ['main_admin', 'manager', 'technician', 'telecaller'];
const SECTIONS: Section[] = ['team', 'jobs', 'bills', 'quotations', 'leads', 'expenses', 'reports'];
const OPS: Op[] = ['create', 'reset_password', 'set_active', 'update'];

export const toEmail = (u: string) => `${u.trim().toLowerCase()}@users.fixermax.app`;

/** Who may manage which logins. Only the main admin creates managers or changes roles/access. */
export function authorize(caller: { role: Role; sections: Section[] }, op: Op, targetRole: Role): boolean {
  if (caller.role === 'main_admin') return true;
  if (caller.role !== 'manager' || op === 'update') return false;
  if (targetRole === 'technician') return caller.sections.includes('team');
  if (targetRole === 'telecaller') return caller.sections.includes('leads');
  return false;
}

type Result = { ok: true } | { ok: false; error: string };
const fail = (error: string): Result => ({ ok: false, error });

// deno-lint-ignore no-explicit-any
export function validateRequest(b: any): Result {
  if (!b || !OPS.includes(b.op)) return fail('Unknown operation');
  if (b.op === 'create' || b.op === 'reset_password') {
    if (typeof b.password !== 'string' || b.password.length < 8) return fail('Password must be at least 8 characters');
  }
  if (b.op === 'create') {
    if (typeof b.username !== 'string' || !/^[a-z0-9._]{3,30}$/.test(b.username)) {
      return fail('Username: 3-30 small letters, numbers, dot or underscore');
    }
    if (typeof b.full_name !== 'string' || !b.full_name.trim()) return fail('Name is required');
  }
  if ((b.op === 'create' || b.op === 'update') && b.role !== undefined && !ROLES.includes(b.role)) return fail('Unknown role');
  if (b.op === 'create' && b.role === undefined) return fail('Unknown role');
  if (b.sections !== undefined) {
    if (!Array.isArray(b.sections)) return fail('Sections must be a list');
    const bad = b.sections.find((s: string) => !SECTIONS.includes(s as Section));
    if (bad) return fail(`Unknown section: ${bad}`);
  }
  if (b.op !== 'create' && typeof b.user_id !== 'string') return fail('user_id is required');
  if (b.op === 'set_active' && typeof b.active !== 'boolean') return fail('active must be true or false');
  return { ok: true };
}
