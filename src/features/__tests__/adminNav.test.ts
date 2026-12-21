import { adminNav, adminPhoneNav } from '../adminNav';

const labels = (x: { label: string }[]) => x.map((i) => i.label);

test('main admin sees every section including users and activity', () => {
  expect(labels(adminNav({ role: 'main_admin', sections: [] }))).toEqual(
    ['Dashboard', 'Team', 'Jobs', 'Bills', 'Quotations', 'Leads', 'Rate list', 'Users', 'Activity log']);
});
test('manager sees only switched-on sections, never the activity log', () => {
  expect(labels(adminNav({ role: 'manager', sections: ['jobs'] }))).toEqual(['Dashboard', 'Jobs']);
  expect(labels(adminNav({ role: 'manager', sections: ['team', 'bills'] }))).toEqual(['Dashboard', 'Team', 'Bills', 'Rate list', 'Users']);
});
test('phone bar shows four plus More when there are many sections', () => {
  expect(labels(adminPhoneNav(adminNav({ role: 'main_admin', sections: [] })))).toEqual(['Dashboard', 'Team', 'Jobs', 'Bills', 'More']);
});
