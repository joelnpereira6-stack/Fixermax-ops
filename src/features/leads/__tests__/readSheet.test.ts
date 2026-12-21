import * as XLSX from 'xlsx';
import { sheetRows } from '../readSheet';
import { parseTable } from '@/domain/parseTable';

test('reads a real .xlsx made in Excel, phone stored as a number', () => {
  const ws = XLSX.utils.aoa_to_sheet([['Customer Name', 'Mobile', 'Place'], ['Anil', 9847012345, 'Kowdiar'], ['Meera', '+91 98470 12346', 'Pattom']]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Leads');
  const bytes = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  const r = parseTable(sheetRows(bytes));
  expect(r.leads.map((l) => [l.name, l.phone, l.area])).toEqual([['Anil', '9847012345', 'Kowdiar'], ['Meera', '9847012346', 'Pattom']]);
});
test('reads a .csv file', () => {
  const bytes = new TextEncoder().encode('Name,Phone,Area\nAnil,9847012345,Kowdiar\n');
  expect(parseTable(sheetRows(bytes)).leads).toHaveLength(1);
});
