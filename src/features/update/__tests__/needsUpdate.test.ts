import { needsUpdate } from '../needsUpdate';

test('offers an update only when the server has a higher version code', () => {
  expect(needsUpdate('5', { version_code: 6 })).toBe(true);
  expect(needsUpdate('6', { version_code: 6 })).toBe(false);
  expect(needsUpdate('7', { version_code: 6 })).toBe(false);
});
test('no version on the server, or unknown current version (web, dev): no popup', () => {
  expect(needsUpdate('5', null)).toBe(false);
  expect(needsUpdate(null, { version_code: 9 })).toBe(false);
  expect(needsUpdate('abc', { version_code: 9 })).toBe(false);
});
