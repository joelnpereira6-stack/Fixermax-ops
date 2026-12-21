import { canTransition, missingPhotos, nextAction } from '../jobs';

test('next action follows the job flow', () => {
  expect(nextAction('assigned')).toBe('accept');
  expect(nextAction('accepted')).toBe('reached_site');
  expect(nextAction('reached_site')).toBe('complete');
  expect(nextAction('completed')).toBe('make_bill');
  expect(nextAction('billed')).toBeNull();
  expect(nextAction('cancelled')).toBeNull();
});
test('technicians cannot skip steps', () => {
  expect(canTransition('assigned', 'reached_site', 'technician')).toBe(false);
  expect(canTransition('assigned', 'accepted', 'technician')).toBe(true);
  expect(canTransition('accepted', 'reached_site', 'technician')).toBe(true);
  expect(canTransition('reached_site', 'completed', 'technician')).toBe(true);
});
test('technicians cannot cancel; managers and admin can', () => {
  expect(canTransition('accepted', 'cancelled', 'technician')).toBe(false);
  expect(canTransition('accepted', 'cancelled', 'manager')).toBe(true);
  expect(canTransition('assigned', 'cancelled', 'main_admin')).toBe(true);
});
test('nothing moves out of billed or cancelled', () => {
  expect(canTransition('billed', 'completed', 'main_admin')).toBe(false);
  expect(canTransition('cancelled', 'assigned', 'main_admin')).toBe(false);
});
test('telecallers never change job status', () => {
  expect(canTransition('assigned', 'accepted', 'telecaller')).toBe(false);
});
test('required photos block a step until one is added', () => {
  expect(missingPhotos('complete', true, 0)).toBe(true);
  expect(missingPhotos('complete', true, 1)).toBe(false);
  expect(missingPhotos('reached_site', false, 0)).toBe(false);
});
