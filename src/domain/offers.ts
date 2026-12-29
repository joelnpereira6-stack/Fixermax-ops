import { indianMobile } from '@/lib/whatsapp';

/** The word staff put in a message where the customer's name goes. */
export const NAME_TAG = '{name}';

/** A name fit for a greeting, or null (Unknown, a date or a number saved as the name). */
export function greetingName(name: string | null | undefined): string | null {
  const n = (name ?? '').replace(/\s+/g, ' ').trim();
  if (!n || /^unknown$/i.test(n) || /^[\d+(]/.test(n) || !/\p{L}{2}/u.test(n)) return null;
  return n;
}

/** Puts the customer's name in the message. With no usable name, "Hi {name}," becomes "Hi,". */
export function fillMessage(message: string, name: string | null | undefined): string {
  const n = greetingName(name);
  return (n ? message.replace(/\{name\}/gi, () => n) : message.replace(/[ \t]*\{name\}/gi, '')).trim();
}

export type SkipReason = 'sent' | 'no_marketing' | 'bad_number' | 'same_number';
type P = { id: string; phone: string; no_marketing?: boolean };

/** Who can get this offer: leaves out people who already got it, asked not to, have no mobile number, or are listed twice. */
export function offerRecipients<T extends P>(leads: T[], sentPhones: Iterable<string>): { ok: T[]; skipped: Record<SkipReason, number> } {
  const sent = new Set([...sentPhones].map((p) => indianMobile(p) ?? p));
  const seen = new Set<string>();
  const skipped: Record<SkipReason, number> = { sent: 0, no_marketing: 0, bad_number: 0, same_number: 0 };
  const ok: T[] = [];
  for (const l of leads) {
    const ph = indianMobile(l.phone);
    if (l.no_marketing) skipped.no_marketing++;
    else if (!ph) skipped.bad_number++;
    else if (sent.has(ph)) skipped.sent++;
    else if (seen.has(ph)) skipped.same_number++;
    else { seen.add(ph); ok.push(l); }
  }
  return { ok, skipped };
}

/** "Left out: 3 already got it, 1 asked not to be messaged" or null. */
export function skippedText(s: Record<SkipReason, number>): string | null {
  const parts = [
    s.sent && `${s.sent} already got it`, s.no_marketing && `${s.no_marketing} asked not to be messaged`,
    s.bad_number && `${s.bad_number} without a mobile number`, s.same_number && `${s.same_number} listed twice`,
  ].filter(Boolean);
  return parts.length ? `Left out: ${parts.join(', ')}` : null;
}
