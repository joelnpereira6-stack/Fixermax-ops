export type ParsedRate = { name: string; unit: string; rate_paise: number };

const MONEY = /(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?\s*(?:\/-|rs|rupees)?/gi;
const toPaise = (whole: string, frac?: string) => Number(whole.replace(/,/g, '')) * 100 + (frac ? Number(frac.padEnd(2, '0')) : 0);
const tidyUnit = (u: string) => { const t = u.trim().replace(/\s+/g, ' ').replace(/^\/\s*/, 'per ').replace(/^per\b/i, 'Per'); return t ? t[0].toUpperCase() + t.slice(1) : ''; };

/** One item per line, from WhatsApp or Excel: "AC service, Per AC, 800" · "Copper pipe 5/8 + 3/8 – ₹2,200 per metre" · Excel rows (tabs).
 *  The last amount on the line is the rate. A "per …" phrase is the unit (default "Per item"). */
export function parseRates(text: string): { rates: ParsedRate[]; errors: string[] } {
  const rates: ParsedRate[] = [];
  const errors: string[] = [];
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim().replace(/^[-•*\d]+[.)]\s+/, '');
    if (!line) return;
    if (/^(item|items|description|name)\b.*\b(rate|price|amount)\b/i.test(line)) return; // header row
    let name = '';
    let unit = '';
    let paise: number | null = null;
    if (line.includes('\t')) {
      const cols = line.split('\t').map((c) => c.trim()).filter(Boolean);
      const last = cols[cols.length - 1] ?? '';
      const m = [...last.matchAll(MONEY)].pop();
      if (m && cols.length >= 2) {
        paise = toPaise(m[1], m[2]);
        name = cols[0];
        unit = cols.length >= 3 ? cols.slice(1, -1).join(' ') : '';
      }
    }
    if (paise === null) {
      const all = [...line.matchAll(MONEY)].filter((m) => !/\d\s*\/\s*$/.test(line.slice(0, m.index ?? 0)) && !/^\s*\/\s*\d/.test(line.slice((m.index ?? 0) + m[0].length)));
      const m = all.pop();
      if (!m) { errors.push(`Line ${i + 1}: no price`); return; }
      paise = toPaise(m[1], m[2]);
      let rest = (line.slice(0, m.index) + ' ' + line.slice((m.index ?? 0) + m[0].length)).trim();
      const per = rest.match(/(?:^|[\s,;:|–-])(per\s+[a-z][a-z ]*?|\/\s*[a-z]+)\s*$/i) ?? rest.match(/[,;|]\s*(per\s+[a-z][a-z ]*?)\s*(?:[,;|]|$)/i);
      if (per) { unit = per[1]; rest = rest.replace(per[0], ' '); }
      name = rest;
    }
    name = name.replace(/\s*[,;:|–—=-]+\s*$/g, '').replace(/^\s*[,;:|–—=-]+\s*/g, '').replace(/\s+/g, ' ').trim();
    unit = tidyUnit(unit) || 'Per item';
    if (!name) { errors.push(`Line ${i + 1}: no item name`); return; }
    if (paise === null || !Number.isFinite(paise)) { errors.push(`Line ${i + 1}: no price`); return; }
    rates.push({ name, unit, rate_paise: paise });
  });
  return { rates, errors };
}
