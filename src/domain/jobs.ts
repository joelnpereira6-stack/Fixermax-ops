import type { Role } from './roles';

export type JobStatus = 'assigned' | 'accepted' | 'reached_site' | 'completed' | 'billed' | 'cancelled';
export type JobAction = 'accept' | 'reached_site' | 'complete' | 'make_bill';

export const JOB_FLOW: JobStatus[] = ['assigned', 'accepted', 'reached_site', 'completed', 'billed'];
export const STATUS_LABEL: Record<JobStatus, string> = {
  assigned: 'Assigned',
  accepted: 'Accepted',
  reached_site: 'On site',
  completed: 'Completed',
  billed: 'Billed',
  cancelled: 'Cancelled',
};

const NEXT: Record<JobStatus, JobAction | null> = {
  assigned: 'accept',
  accepted: 'reached_site',
  reached_site: 'complete',
  completed: 'make_bill',
  billed: null,
  cancelled: null,
};

export function nextAction(s: JobStatus): JobAction | null {
  return NEXT[s];
}

export function canTransition(from: JobStatus, to: JobStatus, role: Role): boolean {
  if (from === 'billed' || from === 'cancelled') return false;
  if (to === 'cancelled') return role === 'main_admin' || role === 'manager';
  if (role === 'telecaller') return false;
  const i = JOB_FLOW.indexOf(from);
  return JOB_FLOW[i + 1] === to;
}

export function missingPhotos(_step: 'reached_site' | 'complete', required: boolean, photoCount: number): boolean {
  return required && photoCount < 1;
}
