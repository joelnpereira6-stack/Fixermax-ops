import { adminMoreNav, adminNav, adminPhoneNav } from '../adminNav';

const labels = (x: { label: string }[]) => x.map((i) => i.label);

test('main admin sees every section including users and activity', () => {
  expect(labels(adminNav({ role: 'main_admin', sections: [] }))).toEqual(
    ['Dashboard', 'Team', 'Jobs', 'Bills', 'Sales reports', 'Quotations', 'Leads', 'Customers', 'Expenses', 'Rate list', 'Users', 'Activity log', 'Export']);
});
test('manager sees only switched-on sections, never the activity log', () => {
  expect(labels(adminNav({ role: 'manager', sections: ['jobs'] }))).toEqual(['Dashboard', 'Jobs', 'Customers']);
  expect(labels(adminNav({ role: 'manager', sections: ['team', 'bills'] }))).toEqual(['Dashboard', 'Team', 'Bills', 'Sales reports', 'Customers', 'Rate list', 'Users']);
  expect(labels(adminNav({ role: 'manager', sections: ['expenses'] }))).toEqual(['Dashboard', 'Expenses']);
});
test('main admin phone bar puts Users up front, the rest under More', () => {
  const all = adminNav({ role: 'main_admin', sections: [] });
  expect(labels(adminPhoneNav(all))).toEqual(['Dashboard', 'Jobs', 'Users', 'Team', 'More']);
  expect(labels(adminMoreNav(all))).toEqual(['Bills', 'Sales reports', 'Quotations', 'Leads', 'Customers', 'Expenses', 'Rate list', 'Activity log', 'Export']);
});
test('every section is reachable on the phone: bar plus More covers all', () => {
  for (const sections of [[], ['jobs'], ['team', 'bills'], ['team', 'jobs', 'bills', 'quotations', 'leads']] as const) {
    const all = adminNav({ role: 'manager', sections: [...sections] });
    const bar = labels(adminPhoneNav(all)).filter((l) => l !== 'More');
    expect([...bar, ...labels(adminMoreNav(all))].sort()).toEqual(labels(all).sort());
  }
});
test('short menus need no More tab', () => {
  expect(labels(adminPhoneNav(adminNav({ role: 'manager', sections: ['jobs'] })))).toEqual(['Dashboard', 'Jobs', 'Customers']);
});
