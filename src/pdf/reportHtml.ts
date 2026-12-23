import { badgeSvg, BUSINESS, esc } from './documentHtml';

export type Report = {
  title: string;
  period: string;
  summary: [string, string][];
  columns: { label: string; right?: boolean }[];
  rows: string[][];
  note?: string;
  /** Extra tables after the main one, each with its own heading. */
  sections?: { title: string; columns: { label: string; right?: boolean }[]; rows: string[][] }[];
};

/** Any data sheet (leads, expenses, attendance, bills…) on the same Fixermax letterhead as the invoice. */
export function reportHtml(r: Report): string {
  const landscape = r.columns.length > 6;
  const printed = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  const head = r.columns.map((c) => `<th${c.right ? ' class="r"' : ''}>${esc(c.label)}</th>`).join('');
  const body = r.rows.length
    ? r.rows.map((row) => `<tr>${row.map((v, i) => `<td${r.columns[i]?.right ? ' class="r"' : ''}>${esc(v)}</td>`).join('')}</tr>`).join('')
    : `<tr><td colspan="${r.columns.length}" style="text-align:center;color:#6B6B6B;padding:28px">Nothing to show for this period</td></tr>`;
  const sum = r.summary.map(([k, v]) => `<div class="s"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.title)}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Saira:ital,wght@0,500;0,700;1,500;1,800&family=Inter:wght@400;600&display=swap">
<style>
@page{size:${landscape ? 'A4 landscape' : 'A4'};margin:0}*{box-sizing:border-box}
body{margin:0;font-family:Inter,Arial,sans-serif;color:#141414;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.page{width:${landscape ? '297mm' : '210mm'};padding:12.7mm 12.7mm 32mm}
.h{display:flex;justify-content:space-between;align-items:flex-start}
.slogan{margin:8px 0 0;color:#4A4A4A;font-family:Saira,sans-serif;font-style:italic;font-weight:500;font-size:13px}
h1{margin:0;padding-top:34px;font-family:Saira,sans-serif;font-style:italic;font-weight:800;font-size:32px;line-height:1;text-align:right}
.p{text-align:right;margin:6px 0 0;font-size:13px;font-weight:600;color:#4A4A4A}
.sum{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px;padding:12px 0;border-top:3px solid #141414;border-bottom:1px solid #D6D6D6}
.s{flex:1;min-width:110px;background:#F6F6F3;padding:8px 10px}.s span{display:block;font-size:11px;color:#6B6B6B;text-transform:uppercase;letter-spacing:.05em}.s b{font-family:Saira,sans-serif;font-size:17px}
.s:first-child{background:#FFC800}.s:first-child span{color:#141414}
table{width:100%;border-collapse:collapse;margin-top:14px}
thead{display:table-header-group}tr{page-break-inside:avoid}
th{background:#141414;color:#fff;font-size:10.5px;font-weight:600;letter-spacing:.05em;text-transform:uppercase;text-align:left;padding:8px 8px}
td{padding:7px 8px;font-size:12px;border-bottom:1px solid #D6D6D6;vertical-align:top}
tbody tr:nth-child(even) td{background:#FAFAF8}
.r{text-align:right;white-space:nowrap}th.r{text-align:right}
.note{margin-top:12px;font-size:11.5px;color:#4A4A4A}
.foot{position:fixed;left:0;right:0;bottom:0;height:24mm;background:#141414;color:#fff;display:flex;align-items:center;gap:14px;padding:0 12.7mm}
.foot p{margin:0;font-size:11px;color:#E0E0E0}.foot .y{font-family:Saira,sans-serif;font-weight:700;font-size:14px;color:#FFC800;margin-bottom:2px}
h2{margin:22px 0 0;font-family:Saira,sans-serif;font-style:italic;font-weight:800;font-size:18px}
</style></head><body><div class="page">
<div class="h"><div>${badgeSvg('logo', 230, { box: '#141414', text: '#FFFFFF', slash: '#FFC800' })}<p class="slogan">${BUSINESS.slogan}</p></div>
<div><h1>${esc(r.title.toUpperCase())}</h1><p class="p">${esc(r.period)}</p></div></div>
<div class="sum">${sum}</div>
<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
${(r.sections ?? []).filter((x) => x.rows.length).map((x) => `<h2>${esc(x.title)}</h2><table><thead><tr>${x.columns.map((c) => `<th${c.right ? ' class="r"' : ''}>${esc(c.label)}</th>`).join('')}</tr></thead><tbody>${x.rows.map((row) => `<tr>${row.map((v, i) => `<td${x.columns[i]?.right ? ' class="r"' : ''}>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`).join('')}
${r.note ? `<p class="note">${esc(r.note)}</p>` : ''}
<p class="note">Printed ${esc(printed)} · ${r.rows.length} rows</p>
<div class="foot">${badgeSvg('mark', 50, { box: '#FFFFFF', text: '#141414', slash: '#FFC800' })}<div><p class="y">${BUSINESS.name}</p><p>${BUSINESS.office} · ${BUSINESS.managedBy} · ${BUSINESS.web}</p><p>Call ${BUSINESS.call} · WhatsApp only ${BUSINESS.whatsapp}</p></div></div>
</div></body></html>`;
}
