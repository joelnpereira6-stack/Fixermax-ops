import { parseRates } from '../parseRates';

test('comma lines with a unit column', () => {
  expect(parseRates('AC service, Per AC, 800').rates).toEqual([{ name: 'AC service', unit: 'Per AC', rate_paise: 80000 }]);
});
test('₹ amounts with thousands commas and "per metre" after the price', () => {
  expect(parseRates('AC copper pipe (5/8 + 3/8) – ₹2,200 per metre').rates)
    .toEqual([{ name: 'AC copper pipe (5/8 + 3/8)', unit: 'Per metre', rate_paise: 220000 }]);
});
test('Excel rows (tabs) and a header row is skipped', () => {
  const r = parseRates('Item\tUnit\tRate\nGas refill R32\tPer AC\t3,500\nCore cutting\tPer core\t500.50');
  expect(r.rates).toEqual([
    { name: 'Gas refill R32', unit: 'Per AC', rate_paise: 350000 },
    { name: 'Core cutting', unit: 'Per core', rate_paise: 50050 },
  ]);
});
test('numbered WhatsApp list, "Rs" and "/-", no unit → Per item', () => {
  expect(parseRates('1. Stand fixing - Rs 1500/-').rates).toEqual([{ name: 'Stand fixing', unit: 'Per item', rate_paise: 150000 }]);
});
test('a line without a price is reported, the rest still read', () => {
  const r = parseRates('Pipe cleaning\nDrain pipe, per metre, 150');
  expect(r.errors).toEqual(['Line 1: no price']);
  expect(r.rates).toEqual([{ name: 'Drain pipe', unit: 'Per metre', rate_paise: 15000 }]);
});
