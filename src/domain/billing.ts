export type DocKind = 'invoice' | 'quotation';
export type Line = { description: string; unit: string; qty: number; ratePaise: number };
export type Totals = { subtotal: number; discount: number; gst: number; total: number };

export function lineAmount(l: Line): number {
  return Math.round(l.qty * l.ratePaise);
}

export function totals(lines: Line[], discountPaise: number, gstPercent: number | null): Totals {
  const subtotal = lines.reduce((s, l) => s + lineAmount(l), 0);
  const discount = Math.min(Math.max(0, Math.round(discountPaise)), subtotal);
  const taxable = subtotal - discount;
  const gst = gstPercent ? Math.round((taxable * gstPercent) / 100) : 0;
  return { subtotal, discount, gst, total: taxable + gst };
}

export function docNumber(kind: DocKind, n: number): string {
  return `${kind === 'invoice' ? 'FXM-' : 'FXM-Q-'}${String(n).padStart(4, '0')}`;
}
