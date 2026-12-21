import * as XLSX from 'xlsx';

/** First sheet of an .xlsx / .xls / .csv file as rows of cells. */
export function sheetRows(bytes: Uint8Array): unknown[][] {
  const wb = XLSX.read(bytes, { type: 'array', cellDates: false, raw: false });
  const first = wb.SheetNames[0];
  if (!first) return [];
  return XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[first], { header: 1, raw: false, defval: '', blankrows: false });
}
