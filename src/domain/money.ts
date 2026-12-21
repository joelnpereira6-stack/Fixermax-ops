function groupIndian(n: string): string {
  if (n.length <= 3) return n;
  const last3 = n.slice(-3);
  const rest = n.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${rest},${last3}`;
}

/** 200000 paise -> "₹ 2,000"; shows paise only when not whole rupees. */
export function formatINR(paise: number): string {
  const neg = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const rupees = Math.floor(abs / 100);
  const p = abs % 100;
  const body = groupIndian(String(rupees)) + (p ? `.${String(p).padStart(2, '0')}` : '');
  return `${neg ? '– ' : ''}₹ ${body}`;
}

/** "1,500" / "₹ 2,000" / "99.5" -> paise; null when not a valid non-negative amount. */
export function rupeesToPaise(input: string): number | null {
  const s = input.replace(/[₹,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const [r, d = ''] = s.split('.');
  return Number(r) * 100 + Number(d.padEnd(2, '0'));
}
