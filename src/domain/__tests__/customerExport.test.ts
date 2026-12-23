import { customersCsv, numbersText } from '../customerExport';

const c = (o: object) => ({ name: 'Faseela', phone: '9847012345', alt_phone: null, email: null, area: 'Pattom', address: 'TC 1/2, "Rose" villa', map_url: null, ac_units: null, source: 'Instagram', bills: 2, billed: 380000, paid: 300000, first_bill: '2026-12-02', last_bill: '2026-12-20', services: 'AC service, Gas refill', ...o });

test('numbers only: one column, kept as text so Excel shows all digits', () => {
  expect(customersCsv([c({})], 'numbers')).toBe('\uFEFFPhone\r\n="9847012345"\r\n');
});
test('name, number and location', () => {
  expect(customersCsv([c({ area: null })], 'contact')).toBe('\uFEFFName,Phone,Location\r\nFaseela,="9847012345","TC 1/2, ""Rose"" villa"\r\n');
});
test('full data has money in rupees and dates as dd/mm/yyyy', () => {
  const line = customersCsv([c({})], 'full').split('\r\n')[1];
  expect(line).toContain(',2,3800.00,3000.00,02/12/2026,20/12/2026,"AC service, Gas refill"');
});
test('numbers text lists each number once', () => {
  expect(numbersText([c({}), c({ name: 'X' }), c({ phone: '9746000111' })])).toBe('9847012345\n9746000111');
});
