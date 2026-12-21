import { parseTable, detectColumns, splitPasted } from '../parseTable';

test('finds columns from common header names, in any order and spelling', () => {
  const rows = [
    ['Sl No', 'Customer Name', 'Mobile No.', 'Place', 'E-mail', 'Location link', 'Remarks'],
    ['1', 'Anil Kumar', '+91 98470 12345', 'Kowdiar', 'anil@example.com', 'https://maps.app.goo.gl/x1', 'Wants 2 AC service'],
    ['2', 'Meera', '9847012346', 'Pattom', '', '', ''],
  ];
  const r = parseTable(rows);
  expect(r.leads).toEqual([
    { name: 'Anil Kumar', phone: '9847012345', area: 'Kowdiar', email: 'anil@example.com', map_url: 'https://maps.app.goo.gl/x1', notes: 'Wants 2 AC service', address: null, alt_phone: null },
    { name: 'Meera', phone: '9847012346', area: 'Pattom', email: null, map_url: null, notes: null, address: null, alt_phone: null },
  ]);
  expect(r.columns.phone).toBe(2);
});

test('Malayalam-style and short headers: ph, contact, address, location', () => {
  const c = detectColumns([['Name', 'Ph', 'Address', 'Location', 'Alt number']]);
  expect(c.header).toBe(true);
  expect(c.map).toMatchObject({ name: 0, phone: 1, address: 2, area: 3, alt_phone: 4 });
});

test('no header row: works out columns from the data', () => {
  const rows = [
    ['9847012345', 'Anil', 'Kowdiar'],
    ['9847012346', 'Meera Nair', 'Pattom'],
    ['9847012347', 'Joseph', 'Kazhakuttam'],
  ];
  const r = parseTable(rows);
  expect(r.leads.map((l) => [l.name, l.phone, l.area])).toEqual([['Anil', '9847012345', 'Kowdiar'], ['Meera Nair', '9847012346', 'Pattom'], ['Joseph', '9847012347', 'Kazhakuttam']]);
});

test('skips rows without a valid mobile number and repeated numbers, and says why', () => {
  const rows = [['Name', 'Phone'], ['A', '12345'], ['B', '9847012345'], ['C', '98470-12345'], ['', '']];
  const r = parseTable(rows);
  expect(r.leads.map((l) => l.name)).toEqual(['B']);
  expect(r.errors).toEqual(['Row 2: no 10-digit mobile number', 'Row 4: same phone as row 3']);
});

test('phone numbers stored by Excel as numbers or with .0 still work', () => {
  const r = parseTable([['Name', 'Phone'], ['A', 9847012345 as unknown as string], ['B', '9847012346.0']]);
  expect(r.leads.map((l) => l.phone)).toEqual(['9847012345', '9847012346']);
});

test('missing name becomes "Unknown" so the lead is not lost', () => {
  expect(parseTable([['Phone', 'Area'], ['9847012345', 'Pattom']]).leads[0].name).toBe('Unknown');
});

test('pasted text from Excel (tabs) or CSV lines split into cells', () => {
  expect(splitPasted('Name\tPhone\nAnil\t9847012345')).toEqual([['Name', 'Phone'], ['Anil', '9847012345']]);
  expect(splitPasted('Anil, "Kowdiar, TVM", 9847012345')).toEqual([['Anil', 'Kowdiar, TVM', '9847012345']]);
});
