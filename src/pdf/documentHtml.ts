import { BADGE_H, F_GLYPH, GLYPH_X, GLYPH_Y, LOGO, MARK, WORDMARK } from '@/brand/paths';
import { lineAmount, totals, type DocKind, type Line } from '@/domain/billing';
import { formatINR } from '@/domain/money';

export type PdfDoc = {
  kind: DocKind;
  number: string;
  date: string; // YYYY-MM-DD
  validUntil?: string | null;
  serviceDate?: string | null;
  technician?: string | null;
  customer: { name: string; phone?: string | null; address?: string | null };
  lines: Line[];
  discountPaise: number;
  gstPercent: number | null;
  notes?: string | null;
  /** Who made the bill and when (shown on every bill). */
  billedBy?: { name: string; role?: string | null; at?: string | null } | null;
  payment?: { status: 'unpaid' | 'partly_paid' | 'paid'; mode: 'cash' | 'upi' | 'card' | 'bank' | null; paidPaise: number };
};

export const BUSINESS = {
  name: 'Fixermax Services',
  office: 'Head Office: Kazhakuttam, Trivandrum, Kerala',
  call: '89215 88369',
  whatsapp: '89436 68824',
  managedBy: 'Managed by Doopzy Technologies LTD',
  web: 'doopzy.com',
  slogan: 'Quick service on your doorstep',
};

export const esc = (s: string | null | undefined) =>
  (s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const dmy = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
};
const qty = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100));
const MODE: Record<string, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', bank: 'Bank transfer' };

export function badgeSvg(kind: 'logo' | 'mark', width: number, c: { box: string; text: string; slash: string }) {
  const g = kind === 'logo' ? LOGO : MARK;
  const h = (width * BADGE_H) / g.width;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${h.toFixed(1)}" viewBox="0 0 ${g.width} ${BADGE_H}" role="img" aria-label="Fixermax">
<path d="${g.box}" fill="${c.box}"/><path d="${g.slash}" fill="${c.slash}"/>
<g transform="translate(${GLYPH_X} ${GLYPH_Y})"><path d="${kind === 'logo' ? WORDMARK : F_GLYPH}" fill="${c.text}"/></g></svg>`;
}

/** The approved Fixermax A4 invoice / quotation, as a self-contained HTML page for PDF printing. */
export function documentHtml(doc: PdfDoc): string {
  const t = totals(doc.lines, doc.discountPaise, doc.gstPercent);
  const isQuote = doc.kind === 'quotation';
  const lab = 'font-size:11px;font-weight:600;letter-spacing:.08em;text-transform:uppercase;color:#6B6B6B;margin:0 0 6px';
  const rows = doc.lines.map((l, i) => `<tr>
<td class="n">${i + 1}</td><td>${esc(l.description)}${l.unit ? `<div class="u">${esc(l.unit)}</div>` : ''}</td>
<td class="r">${qty(l.qty)}</td><td class="r">${formatINR(l.ratePaise).replace('₹ ', '')}</td><td class="r b">${formatINR(lineAmount(l)).replace('₹ ', '')}</td></tr>`).join('');
  const tot = (k: string, v: string, bold = false) => `<div class="tot${bold ? ' b' : ''}"><span>${k}</span><span>${v}</span></div>`;
  const pay = doc.payment && !isQuote
    ? tot('Amount paid', formatINR(doc.payment.paidPaise)) + tot('Balance due', formatINR(Math.max(t.total - doc.payment.paidPaise, 0)), true)
    : '';
  const details = isQuote
    ? `No: <b>${esc(doc.number)}</b><br>Date: ${dmy(doc.date)}${doc.validUntil ? `<br>Valid until: ${dmy(doc.validUntil)}` : ''}`
    : `No: <b>${esc(doc.number)}</b><br>Date: ${dmy(doc.date)}${doc.serviceDate ? `<br>Service date: ${dmy(doc.serviceDate)}` : ''}${doc.technician ? `<br>Service by: ${esc(doc.technician)}` : ''}`;
  const ROLE: Record<string, string> = { main_admin: 'Admin', manager: 'Manager', technician: 'Technician', telecaller: 'Telecaller' };
  const madeAt = doc.billedBy?.at ? new Date(doc.billedBy.at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : '';
  const madeBy = doc.billedBy ? `<p class="t" style="margin-top:14px;color:#4A4A4A;font-size:12px">${isQuote ? 'Quote' : 'Bill'} made by <b>${esc(doc.billedBy.name)}</b>${doc.billedBy.role ? ` (${ROLE[doc.billedBy.role] ?? esc(doc.billedBy.role)})` : ''}${madeAt ? ` · ${esc(madeAt)}` : ''}</p>` : '';
  const left = isQuote
    ? `<p style="${lab}">Terms</p><p class="t">1. This quotation is valid${doc.validUntil ? ` until ${dmy(doc.validUntil)}` : ' for 15 days'}.<br>2. Pipe and cable are charged on actual metres used at site.<br>3. Payment by Cash, UPI, Card or Bank transfer on completion.</p>`
    : `<p style="${lab}">Payment</p><p class="t">${doc.payment?.mode ? `Paid by ${MODE[doc.payment.mode]}` : 'Cash · UPI · Card · Bank transfer'}${doc.payment?.status === 'paid' ? ' · <b>PAID</b>' : ''}</p>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(doc.number)} · ${esc(doc.customer.name)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Saira:ital,wght@0,500;0,700;1,500;1,800&family=Inter:wght@400;600&display=swap">
<style>
@page{size:A4;margin:0}*{box-sizing:border-box}
body{margin:0;font-family:Inter,Arial,sans-serif;color:#141414;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{width:210mm;padding:12.7mm 12.7mm 34mm}
.h{display:flex;justify-content:space-between;align-items:flex-start}
.slogan{margin:8px 0 0;color:#4A4A4A;font-family:Saira,sans-serif;font-style:italic;font-weight:500;font-size:14px}
h1{margin:0;padding-top:52px;font-family:Saira,sans-serif;font-style:italic;font-weight:800;font-size:44px;line-height:1;letter-spacing:.02em;text-align:right}
.sub{text-align:right;margin:6px 0 0;font-size:13px;font-weight:600;color:#4A4A4A}
.row{display:grid;grid-template-columns:1.15fr 1fr .9fr;gap:24px;margin-top:22px;padding:14px 0;border-top:3px solid #141414;border-bottom:1px solid #D6D6D6}
.t{margin:0;font-size:13px;line-height:1.5}
table{width:100%;border-collapse:collapse;margin-top:18px}
th{background:#141414;color:#fff;font-size:11px;font-weight:600;letter-spacing:.06em;text-transform:uppercase;text-align:left;padding:9px 10px}
td{padding:8px 10px;font-size:13px;border-bottom:1px solid #D6D6D6;vertical-align:top}
.n{color:#6B6B6B;width:24px}.r{text-align:right;white-space:nowrap}.b{font-weight:600}.u{font-size:11px;color:#6B6B6B;margin-top:2px}
th.r{text-align:right}
.bottom{display:grid;grid-template-columns:1fr 270px;gap:28px;margin-top:18px;page-break-inside:avoid}
.tot{display:flex;justify-content:space-between;padding:7px 10px;font-size:13px;border-bottom:1px solid #D6D6D6}
.grand{display:flex;justify-content:space-between;align-items:center;padding:11px 10px;background:#FFC800;margin-top:8px;font-family:Saira,sans-serif;font-weight:700}
.grand span:first-child{font-size:15px}.grand span:last-child{font-size:19px}
.sig{display:flex;gap:48px;margin-top:40px;page-break-inside:avoid}.sig div{flex:1;border-top:1px solid #141414;padding-top:6px;font-size:12px;color:#4A4A4A}
.foot{position:fixed;left:0;right:0;bottom:0;height:28mm;background:#141414;color:#fff;display:flex;align-items:center;gap:14px;padding:0 12.7mm}
.foot p{margin:0;font-size:11.5px;color:#E0E0E0}.foot .y{font-family:Saira,sans-serif;font-weight:700;font-size:15px;color:#FFC800;margin-bottom:3px}
</style></head><body><div class="page">
<div class="h"><div>${badgeSvg('logo', 270, { box: '#141414', text: '#FFFFFF', slash: '#FFC800' })}<p class="slogan">${BUSINESS.slogan}</p></div>
<div><h1>${isQuote ? 'QUOTATION' : 'INVOICE'}</h1>${isQuote ? '<p class="sub">AC service and installation</p>' : ''}</div></div>
<div class="row">
<div><p style="${lab}">From</p><p class="t"><b>${BUSINESS.name}</b><br>${BUSINESS.office.replace(', Kerala', ',<br>Kerala')}<br>Call: ${BUSINESS.call}<br>WhatsApp only: ${BUSINESS.whatsapp}</p></div>
<div><p style="${lab}">${isQuote ? 'Quote for' : 'Bill to'}</p><p class="t"><b>${esc(doc.customer.name)}</b>${doc.customer.address ? `<br>${esc(doc.customer.address)}` : ''}${doc.customer.phone ? `<br>Phone: ${esc(doc.customer.phone)}` : ''}</p></div>
<div><p style="${lab}">${isQuote ? 'Quotation details' : 'Invoice details'}</p><p class="t">${details}</p></div>
</div>
<table><thead><tr><th>#</th><th>Description</th><th class="r">Qty</th><th class="r">Rate (₹)</th><th class="r">Amount (₹)</th></tr></thead><tbody>${rows}</tbody></table>
<div class="bottom"><div>${left}${doc.notes ? `<p style="${lab};margin-top:14px">Notes</p><p class="t" style="color:#4A4A4A">${esc(doc.notes)}</p>` : ''}${madeBy}</div>
<div>${tot('Subtotal', formatINR(t.subtotal))}${t.discount ? tot('Discount', `– ${formatINR(t.discount)}`) : ''}${doc.gstPercent ? tot(`GST ${doc.gstPercent}%`, formatINR(t.gst)) : ''}
<div class="grand"><span>${isQuote ? 'Estimated total' : 'Total'}</span><span>${formatINR(t.total)}</span></div>${pay}</div></div>
<div class="sig"><div>${isQuote ? 'Accepted by customer (signature and date)' : 'Customer signature'}</div><div>For ${BUSINESS.name} (authorised signature)</div></div>
<div class="foot">${badgeSvg('mark', 58, { box: '#FFFFFF', text: '#141414', slash: '#FFC800' })}<div><p class="y">Thank you for ${isQuote ? 'considering' : 'choosing'} Fixermax</p><p>${BUSINESS.managedBy} · ${BUSINESS.web}</p><p>Call ${BUSINESS.call} · WhatsApp only ${BUSINESS.whatsapp}</p></div></div>
</div></body></html>`;
}
