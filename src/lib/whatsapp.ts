/** 91 + 10-digit mobile, or null if the number isn't a usable Indian mobile. */
export function indianMobile(phone: string | null | undefined): string | null {
  const d = (phone ?? '').replace(/\D/g, '').replace(/^0+/, '');
  const ten = d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 10 ? d : null;
  return ten ? `91${ten}` : null;
}

/** Opens the customer's WhatsApp chat directly (WhatsApp checks if the number is on WhatsApp). */
export function waLink(phone: string | null | undefined, text?: string): string | null {
  const n = indianMobile(phone);
  if (!n) return null;
  return text ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : `https://wa.me/${n}`;
}
