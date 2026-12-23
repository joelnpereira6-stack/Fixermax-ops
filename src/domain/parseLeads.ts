export type ParsedLead = { name: string; phone: string; area: string | null };

/** One lead per line: "Name, phone, area" or "Name phone". Phones normalised to 10 digits. */
export function parseLeads(text: string): { leads: ParsedLead[]; errors: string[] } {
  const leads: ParsedLead[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const m = line.match(/(\+?\d[\d\s-]{8,}\d)/);
    const digits = m ? m[1].replace(/\D/g, '') : '';
    const phone = digits.length >= 10 ? digits.slice(-10) : '';
    if (!phone || !/^[6-9]/.test(phone)) { errors.push(`Line ${i + 1}: no 10-digit phone number`); return; }
    if (seen.has(phone)) { errors.push(`Line ${i + 1}: same phone as an earlier line`); return; }
    seen.add(phone);
    const before = line.slice(0, m!.index).replace(/[,;\s]+$/, '').trim();
    const after = line.slice(m!.index! + m![1].length).replace(/^[,;\s]+/, '').trim();
    leads.push({ name: before || 'Unknown', phone, area: after || null });
  });
  return { leads, errors };
}

type L = { status: string; follow_up_on: string | null; received_at?: string };

/** new: never called, newest arrival first. today: call-backs due today. Then overdue, upcoming, done. */
export function groupLeads<T extends L>(list: T[], today: string) {
  const g = { new: [] as T[], today: [] as T[], overdue: [] as T[], upcoming: [] as T[], done: [] as T[] };
  for (const l of list) {
    if (l.status === 'converted' || l.status === 'closed') g.done.push(l);
    else if (l.status === 'new' && !l.follow_up_on) g.new.push(l);
    else if (!l.follow_up_on || l.follow_up_on === today) g.today.push(l);
    else if (l.follow_up_on < today) g.overdue.push(l);
    else g.upcoming.push(l);
  }
  g.new.sort((a, b) => (b.received_at ?? '').localeCompare(a.received_at ?? ''));
  return g;
}
