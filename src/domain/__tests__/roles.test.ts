import { can } from '../roles';

test('manager with a section can view and edit it', () => {
  expect(can({ role: 'manager', sections: ['jobs'] }, 'edit', 'jobs')).toBe(true);
  expect(can({ role: 'manager', sections: ['jobs'] }, 'view', 'jobs')).toBe(true);
});
test('manager without a section cannot use it', () => {
  expect(can({ role: 'manager', sections: ['jobs'] }, 'view', 'bills')).toBe(false);
});
test('only the main admin can delete', () => {
  expect(can({ role: 'manager', sections: ['jobs', 'bills', 'leads'] }, 'delete', 'jobs')).toBe(false);
  expect(can({ role: 'main_admin', sections: [] }, 'delete', 'jobs')).toBe(true);
});
test('main admin can do everything, including users and activity', () => {
  expect(can({ role: 'main_admin', sections: [] }, 'view', 'activity')).toBe(true);
  expect(can({ role: 'main_admin', sections: [] }, 'edit', 'users')).toBe(true);
});
test('staff roles never see activity log or user admin', () => {
  expect(can({ role: 'technician', sections: [] }, 'view', 'activity')).toBe(false);
  expect(can({ role: 'telecaller', sections: [] }, 'view', 'users')).toBe(false);
  expect(can({ role: 'manager', sections: ['team'] }, 'view', 'activity')).toBe(false);
});
