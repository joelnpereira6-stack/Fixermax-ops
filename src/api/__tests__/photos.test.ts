import { compressPlan, photoPath } from '../photoPlan';

test('large photos are resized to 1600px on the long edge', () => {
  expect(compressPlan({ width: 4000, height: 3000 })).toEqual({ width: 1600 });
  expect(compressPlan({ width: 3000, height: 4000 })).toEqual({ height: 1600 });
});
test('small photos are not resized', () => {
  expect(compressPlan({ width: 800, height: 600 })).toBeNull();
});
test('photo paths are grouped by year and month', () => {
  expect(photoPath(new Date('2026-12-21T10:00:00Z'), 'abc')).toBe('2026/12/abc.jpg');
});
