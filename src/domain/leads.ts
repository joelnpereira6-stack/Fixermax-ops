export type LeadOutcome = 'converted' | 'closed' | 'rescheduled' | 'no_answer';
export const OUTCOME_LABEL: Record<LeadOutcome, string> = {
  converted: 'Confirmed',
  closed: 'Not interested',
  rescheduled: 'Call later',
  no_answer: 'Not picked',
};

/** Quick tags for a call. Pick any number. */
export const CALL_TAGS = [
  'Interested', 'Price enquiry', 'Needs quotation', 'Busy', 'Switched off', 'Not reachable', 'Wrong number',
  'Already serviced', 'Out of area', 'Repeat customer', 'Gas refill', 'Installation', 'Repair',
] as const;

export type LeadMark = 'not_called' | 'called' | 'confirmed' | 'not_picked' | 'not_interested';
export const MARK: Record<LeadMark, { label: string; fg: string; bg: string; bar: string }> = {
  not_called: { label: 'Not called', fg: '#7A5A00', bg: '#FFF4CC', bar: '#FFC800' },
  called: { label: 'Called', fg: '#1F4FD8', bg: '#E8EEFF', bar: '#2F6BFF' },
  confirmed: { label: 'Confirmed', fg: '#127A3A', bg: '#E3F6EA', bar: '#1FA855' },
  not_picked: { label: 'Not picked', fg: '#B42318', bg: '#FDE8E6', bar: '#E5372A' },
  not_interested: { label: 'Not interested', fg: '#5C5C58', bg: '#EDEDEA', bar: '#9A9A95' },
};

/** Colour of a lead: yellow not called, blue called, green confirmed, red not picked, grey not interested. */
export function leadMark(l: { status: string; last_called_at: string | null; last_outcome?: string | null }): LeadMark {
  if (l.status === 'converted' || l.last_outcome === 'converted') return 'confirmed';
  if (l.status === 'closed') return 'not_interested';
  if (l.last_outcome === 'no_answer') return 'not_picked';
  if (l.last_called_at || l.last_outcome) return 'called';
  return 'not_called';
}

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
