export type Field = 'name' | 'phone' | 'alt_phone' | 'area' | 'address' | 'email' | 'map_url' | 'notes';
export type TableLead = { name: string; phone: string; alt_phone: string | null; area: string | null; address: string | null; email: string | null; map_url: string | null; notes: string | null };

const HEADER: [Field, RegExp][] = [
  ['alt_phone', /\b(alt|alternate|other|second|2nd|whats ?app)\b.*\b(no|num|number|phone|mobile|ph|contact)\b|^alt/i],
  ['phone', /(phone|mobile|mob|cell|contact|ph\b|ph\.|number|no\.?$|whats ?app)/i],
  ['email', /e-?mail/i],
  ['map_url', /(map|link|gps|pin|url)/i],
  ['address', /(address|addr|house|street|building)/i],
  ['area', /(area|place|location|city|town|locality|district|panchayat|region|loc\b)/i],
  ['name', /(name|customer|client|person)/i],
  ['notes', /(note|remark|comment|requirement|detail|description|query|message)/i],
];

const cell = (v: unknown) => (v == null ? '' : String(v).trim());

/** Mobile number as 10 digits, or '' if it isn't a valid Indian mobile. Handles "+91", spaces, dashes, "9847012345.0". */
export function mobile(v: unknown): string {
  const s = cell(v).replace(/\.0+$/, '');
  const d = s.replace(/\D/g, '');
  const ten = d.length >= 10 ? d.slice(-10) : '';
  return /^[6-9]\d{9}$/.test(ten) ? ten : '';
}
const isEmail = (s: string) => /^\S+@\S+\.\S+$/.test(s);
const isLink = (s: string) => /^https?:\/\//i.test(s) || /maps\.|goo\.gl/i.test(s);

export function detectColumns(rows: unknown[][]): { header: boolean; map: Partial<Record<Field, number>> } {
  const first = (rows[0] ?? []).map(cell);
  const map: Partial<Record<Field, number>> = {};
  const looksLikeHeader = first.length > 0 && !first.some((c) => mobile(c)) && first.some((c) => HEADER.some(([, re]) => re.test(c)));
  if (looksLikeHeader) {
    first.forEach((h, i) => {
      if (/^(s\.?\s?no|sl\.?\s?no|#|no)$/i.test(h)) return; // serial number column
      const hit = HEADER.find(([f, re]) => map[f] === undefined && re.test(h));
      if (hit) map[hit[0]] = i;
    });
    if (map.phone !== undefined) return { header: true, map };
  }
  // No usable header: judge each column by its contents.
  const sample = rows.slice(0, 50);
  const width = Math.max(...sample.map((r) => r.length), 0);
  const score = (i: number, test: (s: string) => boolean) => sample.filter((r) => test(cell(r[i]))).length / Math.max(sample.length, 1);
  const cols = Array.from({ length: width }, (_, i) => i);
  const pick = (test: (s: string) => boolean, min: number, exclude: number[]) =>
    cols.filter((i) => !exclude.includes(i)).map((i) => [i, score(i, test)] as const).filter(([, s]) => s >= min).sort((a, b) => b[1] - a[1])[0]?.[0];
  const used: number[] = [];
  const use = (f: Field, i: number | undefined) => { if (i !== undefined) { map[f] = i; used.push(i); } };
  use('phone', pick((s) => !!mobile(s), 0.5, used));
  use('email', pick(isEmail, 0.3, used));
  use('map_url', pick(isLink, 0.3, used));
  const text = (s: string) => !!s && /[A-Za-z\u0D00-\u0D7F]/.test(s) && !mobile(s) && !isEmail(s) && !isLink(s);
  use('name', pick(text, 0.5, used));
  use('area', pick(text, 0.3, used));
  return { header: false, map };
}

/** Turns spreadsheet rows into leads. Rows without a valid mobile, or repeating one, are skipped with a reason. */
export function parseTable(rows: unknown[][]): { leads: TableLead[]; errors: string[]; columns: Partial<Record<Field, number>> } {
  const { header, map } = detectColumns(rows);
  const leads: TableLead[] = [];
  const errors: string[] = [];
  const seen = new Map<string, number>();
  const get = (r: unknown[], f: Field) => (map[f] === undefined ? '' : cell(r[map[f]!]));
  rows.forEach((r, idx) => {
    if (header && idx === 0) return;
    const rowNo = idx + 1;
    if (!r.some((c) => cell(c))) return;
    const phone = mobile(get(r, 'phone'));
    if (!phone) { errors.push(`Row ${rowNo}: no 10-digit mobile number`); return; }
    if (seen.has(phone)) { errors.push(`Row ${rowNo}: same phone as row ${seen.get(phone)}`); return; }
    seen.set(phone, rowNo);
    const or = (s: string) => s || null;
    leads.push({
      name: get(r, 'name') || 'Unknown', phone,
      area: or(get(r, 'area')), email: or(get(r, 'email')), map_url: or(get(r, 'map_url')), notes: or(get(r, 'notes')),
      address: or(get(r, 'address')), alt_phone: or(mobile(get(r, 'alt_phone'))),
    });
  });
  return { leads, errors, columns: map };
}

/** Pasted text: tab-separated (copied from Excel/Sheets) or comma-separated with "quoted, values". */
export function splitPasted(text: string): string[][] {
  return text.split(/\r?\n/).filter((l) => l.trim()).map((line) => {
    if (line.includes('\t')) return line.split('\t').map((c) => c.trim());
    const out: string[] = [];
    let cur = '';
    let q = false;
    for (const ch of line) {
      if (ch === '"') q = !q;
      else if (ch === ',' && !q) { out.push(cur.trim()); cur = ''; }
      else cur += ch;
    }
    out.push(cur.trim());
    return out;
  });
}
