import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, as, asSuper, addUser, rows } from './harness.mjs';

async function setup() {
  const db = await freshDb();
  const admin = await addUser(db, { role: 'main_admin', username: 'fixermax.admin' });
  const mgr = await addUser(db, { role: 'manager', sections: ['leads'] });
  const mgrNoLeads = await addUser(db, { role: 'manager', sections: ['bills'] });
  const tech = await addUser(db, { role: 'technician', username: 'rahul' });
  const tele1 = await addUser(db, { role: 'telecaller', username: 'divya' });
  const tele2 = await addUser(db, { role: 'telecaller', username: 'anu' });
  await as(db, admin);
  const rs = await db.query(`select import_leads('[{"name":"Anil","phone":"9847012345"},{"name":"","phone":"9847012346"}]'::jsonb, null, 'Sheet') as n`);
  assert.equal(rs.rows[0].n, 2);
  const leads = await rows(db, `select id, phone from leads order by phone`);
  return { db, admin, mgr, mgrNoLeads, tech, tele1, tele2, a: leads[0].id, b: leads[1].id };
}

test('uploaded leads need no telecaller, and every telecaller, admin and leads manager sees them', async () => {
  const s = await setup();
  for (const u of [s.tele1, s.tele2, s.admin, s.mgr]) {
    await as(s.db, u);
    assert.equal((await rows(s.db, `select id from leads`)).length, 2, 'should see both leads');
  }
  for (const u of [s.tech, s.mgrNoLeads]) {
    await as(s.db, u);
    assert.equal((await rows(s.db, `select id from leads`)).length, 0);
  }
});

test('anyone working leads can call: mark called, record result with tags; others see the history', async () => {
  const s = await setup();
  await as(s.db, s.tele2);
  await s.db.query(`select mark_called($1)`, [s.a]);
  let l = (await rows(s.db, `select last_called_by, last_called_at, last_outcome from leads where id=$1`, [s.a]))[0];
  assert.equal(l.last_called_by, s.tele2);
  assert.ok(l.last_called_at);
  assert.equal(l.last_outcome, null);
  await s.db.query(`select record_call($1, 'no_answer', null, null, array['Busy','Switched off',' Busy '])`, [s.a]);
  l = (await rows(s.db, `select last_outcome, last_tags, status from leads where id=$1`, [s.a]))[0];
  assert.equal(l.last_outcome, 'no_answer');
  assert.deepEqual([...l.last_tags].sort(), ['Busy', 'Switched off']);
  // the manager follows up on the same lead
  await as(s.db, s.mgr);
  assert.equal((await rows(s.db, `select id from lead_calls where lead_id=$1`, [s.a])).length, 1);
  await s.db.query(`select record_call($1, 'rescheduled', 'call evening', current_date + 2)`, [s.a]);
  await as(s.db, s.tele1);
  assert.equal((await rows(s.db, `select id from lead_calls where lead_id=$1`, [s.a])).length, 2);
  // a technician cannot
  await as(s.db, s.tech);
  await assert.rejects(s.db.query(`select mark_called($1)`, [s.a]));
  await assert.rejects(s.db.query(`select record_call($1, 'closed', null, null)`, [s.a]));
});

test('any telecaller books the job for an unassigned lead', async () => {
  const s = await setup();
  await as(s.db, s.tele1);
  const j = (await rows(s.db, `select (convert_lead($1, $2, null)).id as id`, [s.a, s.tech]))[0];
  assert.ok(j.id);
  await asSuper(s.db);
  assert.equal((await rows(s.db, `select status from leads where id=$1`, [s.a]))[0].status, 'converted');
});

test('naming the lead names its customer too; telecaller can open that customer', async () => {
  const s = await setup();
  await as(s.db, s.tele2);
  await s.db.query(`select set_lead_name($1, ' Meera Nair ')`, [s.b]);
  const l = (await rows(s.db, `select name, customer_id from leads where id=$1`, [s.b]))[0];
  assert.equal(l.name, 'Meera Nair');
  const c = await rows(s.db, `select name from customers where id=$1`, [l.customer_id]);
  assert.equal(c[0].name, 'Meera Nair');
  await assert.rejects(s.db.query(`select set_lead_name($1, '  ')`, [s.b]));
  await as(s.db, s.tech);
  await assert.rejects(s.db.query(`select set_lead_name($1, 'X')`, [s.b]));
});

test('names of who called are readable by lead workers only', async () => {
  const s = await setup();
  await as(s.db, s.tele1);
  const names = (await rows(s.db, `select staff_names() as r`))[0].r;
  assert.ok(names.some((n) => n.id === s.tele2));
  assert.ok(!names.some((n) => n.id === s.tech));
  await as(s.db, s.tech);
  assert.deepEqual((await rows(s.db, `select staff_names() as r`))[0].r, []);
});
