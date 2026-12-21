import { colors, space, radius } from '../tokens';

test('brand colours match the Fixermax brand kit', () => {
  expect(colors.yellow).toBe('#FFC800');
  expect(colors.black).toBe('#141414');
  expect(colors.grey).toBe('#4A4A4A');
  expect(colors.lightGrey).toBe('#BDBDBD');
  expect(colors.white).toBe('#FFFFFF');
});

test('spacing is a 4px grid and radii are fixed', () => {
  expect(space(4)).toBe(16);
  expect(radius.pill).toBe(999);
});
