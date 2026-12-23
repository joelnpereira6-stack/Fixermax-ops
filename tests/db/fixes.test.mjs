import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, as, asSuper, addUser, addJob, rows } from './harness.mjs';

async function setup() {
  const db = await freshDb();
  const admin = await addUser(db, { role: 'main_admin', username: 'fixermax.admin' });
  const mgr = await addUser(db, { role: 'manager', sections: ['team', 'jobs', 'bills'] });
  const mgrBills = await addUser(db, { role: 'manager', sections: ['bills'] });
  const t1 = await addUser(db, { role: 'technician', username: 'rahul' });
  const tele = await addUser(db, { role: 'telecaller', username: 'divya' });
  return { db, admin, mgr, mgrBills, t1, tele };
}
const invoice = (db, job) => db.query(`insert into documents(kind, job_id, customer_name, lines) values ('invoice', $1, 'Faseela', '[{"name":"Service","qty":1,"ratePaise":500000}]') returning id`, [job]);
async function finish(s, job) {
  await as(s.db, s.t1);
  await s.db.query(`select set_job_status($1,'accepted',null,null,null)`, [job]);
  await s.db.query(`select set_job_status($1,'reached_site',8.5,76.9,null)`, [job]);
  await s.db.query(`select set_job_status($1,'completed',8.5,76.9,null)`, [job]);
}

test('deleting the only bill puts the job back to Completed, and it can be billed again', async () => {
  const s = await setup();
  const j = await addJob(s.db, { tech: s.t1 });
  await finish(s, j);
  const b = (await invoice(s.db, j)).rows[0].id;
  await as(s.db, s.admin);
  await s.db.query(`select remove_record('documents', $1)`, [b]);
  await asSuper(s.db);
  assert.equal((await rows(s.db, `select status from jobs where id=$1`, [j]))[0].status, 'completed');
  await as(s.db, s.t1);
  await invoice(s.db, j);
  await asSuper(s.db);
  assert.equal((await rows(s.db, `select status from jobs where id=$1`, [j]))[0].status, 'billed');
  assert.equal((await rows(s.db, `select count(*)::int n from job_events where job_id=$1 and status='billed'`, [j]))[0].n, 1);
});

test('a job with two bills stays Billed when one is deleted', async () => {
  const s = await setup();
  const j = await addJob(s.db, { tech: s.t1 });
  await finish(s, j);
  const b = (await invoice(s.db, j)).rows[0].id;
  await invoice(s.db, j);
  await as(s.db, s.admin);
  await s.db.query(`select remove_record('documents', $1)`, [b]);
  await asSuper(s.db);
  assert.equal((await rows(s.db, `select status from jobs where id=$1`, [j]))[0].status, 'billed');
});

test('removing a technician hands back their open jobs; finished jobs keep their name', async () => {
  const s = await setup();
  const open = await addJob(s.db, { tech: s.t1 });
  const done = await addJob(s.db, { tech: s.t1 });
  await finish(s, done);
  await as(s.db, s.t1);
  await s.db.query(`select set_job_status($1,'accepted',null,null,null)`, [open]);
  await as(s.db, s.admin);
  await s.db.query(`select remove_user($1)`, [s.t1]);
  await asSuper(s.db);
  const o = (await rows(s.db, `select technician_id, status from jobs where id=$1`, [open]))[0];
  assert.equal(o.technician_id, null);
  assert.equal(o.status, 'assigned');
  assert.equal((await rows(s.db, `select technician_id from jobs where id=$1`, [done]))[0].technician_id, s.t1);
});

test('uploading the same numbers again skips them and changes nothing on them', async () => {
  const s = await setup();
  await as(s.db, s.admin);
  const a = (await rows(s.db, `select import_leads('[{"name":"Anil","phone":"98470 11111","area":"Pattom"},{"name":"Anil","phone":"9847011111"}]'::jsonb, null, 'Sheet A') n`))[0].n;
  assert.equal(a, 1, 'same number twice in one sheet');
  const before = (await rows(s.db, `select * from leads where phone='9847011111'`))[0];
  const b = (await rows(s.db, `select import_leads('[{"name":"Anil K","phone":"+91 9847011111","area":"Ulloor"},{"name":"Bina","phone":"9847022222"}]'::jsonb, null, 'Sheet B') n`))[0].n;
  assert.equal(b, 1, 'only Bina is new');
  const after = (await rows(s.db, `select * from leads where phone='9847011111'`));
  assert.equal(after.length, 1);
  assert.deepEqual({ ...after[0] }, { ...before }, 'existing lead untouched');
  // also skipped when the lead was already closed or confirmed
  await asSuper(s.db);
  await s.db.query(`update leads set status='closed' where phone='9847011111'`);
  await as(s.db, s.admin);
  assert.equal((await rows(s.db, `select import_leads('[{"phone":"9847011111"}]'::jsonb, null, 'Sheet C') n`))[0].n, 0);
});

test('admin or a Team manager re-opens a day checked out by mistake; logged; others cannot', async () => {
  const s = await setup();
  await as(s.db, s.t1);
  await s.db.query(`select check_in(8.5, 76.9, null)`);
  const a = (await rows(s.db, `select (check_out(8.5, 76.9, 50000)).id`))[0].id;
  await assert.rejects(s.db.query(`select reopen_day($1)`, [a]), 'technician');
  await as(s.db, s.mgrBills);
  await assert.rejects(s.db.query(`select reopen_day($1)`, [a]), 'manager without Team');
  await as(s.db, s.mgr);
  await s.db.query(`select reopen_day($1)`, [a]);
  await assert.rejects(s.db.query(`select reopen_day($1)`, [a]), 'already open');
  await asSuper(s.db);
  const r = (await rows(s.db, `select check_out_at, cash_in_hand_paise from attendance where id=$1`, [a]))[0];
  assert.equal(r.check_out_at, null);
  assert.equal(r.cash_in_hand_paise, null);
  assert.equal((await rows(s.db, `select count(*)::int n from activity_log where action='reopen_day' and actor_id=$1`, [s.mgr]))[0].n, 1);
  // the technician can check out again
  await as(s.db, s.t1);
  await s.db.query(`select check_out(8.5, 76.9, 60000)`);
  await as(s.db, s.admin);
  await s.db.query(`select reopen_day($1)`, [a]);
});
