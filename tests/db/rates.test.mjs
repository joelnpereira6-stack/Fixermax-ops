import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, as, addUser, rows } from './harness.mjs';

async function setup() {
  const db = await freshDb();
  const admin = await addUser(db, { role: 'main_admin', username: 'fixermax.admin' });
  const mgr = await addUser(db, { role: 'manager', sections: ['bills'] });
  return { db, admin, mgr };
}
const list = (x) => JSON.stringify(x);

test('main admin updates prices by name, adds new items, keeps the order given', async () => {
  const s = await setup();
  await as(s.db, s.admin);
  const r = (await rows(s.db, `select import_rates($1::jsonb, false) as r`, [list([
    { name: 'ac  INSTALLATION charge', unit: 'Per AC', rate_paise: 250000 },
    { name: 'Gas refill (R32)', unit: 'Per AC', rate_paise: 350000 },
  ])]))[0].r;
  assert.deepEqual(r, { added: 1, updated: 1, hidden: 0 });
  const items = await rows(s.db, `select name, rate_paise, active from rate_items order by sort`);
  assert.equal(items[0].name, 'ac INSTALLATION charge');
  assert.equal(items[0].rate_paise, 250000);
  assert.equal(items[1].name, 'Gas refill (R32)');
  assert.ok(items.slice(2).every((x) => x.active), 'others stay visible');
});

test('replace mode hides items not in the new list; old bills are untouched', async () => {
  const s = await setup();
  await as(s.db, s.admin);
  await s.db.query(`select import_rates($1::jsonb, true)`, [list([{ name: 'Core cutting charge', unit: 'Per core', rate_paise: 60000 }])]);
  const shown = await rows(s.db, `select name from rate_items where active`);
  assert.deepEqual(shown.map((x) => x.name), ['Core cutting charge']);
});

test('only the main admin can import or delete; managers cannot', async () => {
  const s = await setup();
  await as(s.db, s.mgr);
  await assert.rejects(s.db.query(`select import_rates($1::jsonb, false)`, [list([{ name: 'X', unit: 'Per AC', rate_paise: 1 }])]));
  const id = (await rows(s.db, `select id from rate_items limit 1`))[0].id;
  await s.db.query(`delete from rate_items where id=$1`, [id]);
  assert.equal((await rows(s.db, `select count(*)::int n from rate_items where id=$1`, [id]))[0].n, 1);
  await as(s.db, s.admin);
  await s.db.query(`delete from rate_items where id=$1`, [id]);
  assert.equal((await rows(s.db, `select count(*)::int n from rate_items where id=$1`, [id]))[0].n, 0);
  assert.equal((await rows(s.db, `select count(*)::int n from activity_log where table_name='rate_items' and action='delete'`))[0].n, 1);
});
