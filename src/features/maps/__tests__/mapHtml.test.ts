import { routeMapHtml } from '../mapHtml';

test('draws the route line and each pin with its label and time', () => {
  const html = routeMapHtml({
    route: [{ lat: 8.5, lng: 76.9, at: '2026-12-22T04:00:00Z' }, { lat: 8.51, lng: 76.91, at: '2026-12-22T04:30:00Z' }],
    pins: [{ lat: 8.5, lng: 76.9, label: 'Check-in', time: '9:30 AM', kind: 'in' }, { lat: 8.51, lng: 76.91, label: 'Reached: Omega <Ltd>', time: '10:00 AM', kind: 'job' }],
  });
  expect(html).toContain('leaflet');
  expect(html).toContain('[8.5,76.9]');
  expect(html).toContain('Check-in');
  expect(html).not.toContain('<Ltd>');
  expect(html).toContain('&lt;Ltd&gt;');
});
test('with no points it shows a friendly message instead of an empty map', () => {
  const html = routeMapHtml({ route: [], pins: [] });
  expect(html).toContain('No location points for this day');
});
