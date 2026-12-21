export type LeadOutcome = 'converted' | 'closed' | 'rescheduled' | 'no_answer';
export const OUTCOME_LABEL: Record<LeadOutcome, string> = {
  converted: 'Converted',
  closed: 'Closed',
  rescheduled: 'Reschedule',
  no_answer: 'No answer',
};

export function followUpDate(outcome: LeadOutcome, today: Date, picked?: Date): Date | null {
  if (outcome === 'no_answer') {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    return d;
  }
  if (outcome === 'rescheduled') {
    if (!picked) throw new Error('Pick a date for the follow-up call');
    return new Date(picked.getFullYear(), picked.getMonth(), picked.getDate());
  }
  return null;
}
