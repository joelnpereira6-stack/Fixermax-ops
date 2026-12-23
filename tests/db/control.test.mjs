import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, as, asSuper, addUser, addJob, rows } from './harness.mjs';

async function setup() {
  const db = await freshDb();
  const admin = await addUser(db, { role: 'main_admin', username: 'fixermax.admin' });
  const mgr = await addUser(db, { role: 'manager', sections: ['bills', 'jobs', 'leads', 'expenses', 'team'] });
  const t1 = await addUser(db, { role: 'technician', username: 'rahul' });
  const t2 = await addUser(db, { role: 'technician', username: 'anoop' });
  const tele = await addUser(db, { role: 'telecaller', username: 'divya' });
  await asSuper(db);
  await db.query(`update profiles set full_name = initcap(username)`);
  return { db, admin, mgr, t1, t2, tele };
}
const bill = (db, f = {}) => db.query(
  `insert into documents(kind, job_id, customer_name, lines, technician_id) values ($1,$2,'Omega','[{"name":"S","qty":1,"ratePaise":500000}]',$3) returning *`,
  [f.kind ?? 'invoice', f.job ?? null, f.tech ?? null]);
const today = `(now() at time zone 'Asia/Kolkata')::date`;

test('every bill records who made it (name and role)', async () => {
  const s = await setup();
  await as(s.db, s.mgr);
  const d = (await bill(s.db)).rows[0];
  assert.equal(d.billed_by_role, 'manager');
  assert.ok(d.billed_by_name);
});

test('office can say which technician did the work; it counts in that technician\'s day', async () => {
  const s = await setup();
  await as(s.db, s.mgr);
  await bill(s.db, { tech: s.t2 });
  const r = (await rows(s.db, `select tech_day_summary($1, ${today}) as r`, [s.t2]))[0].r;
  assert.equal(r.collection_paise, 500000);
  const d = (await rows(s.db, 'select technician_name from documents'))[0];
  assert.equal(d.technician_name, 'Anoop');
});

test('office can change the technician later; the old one no longer gets it', async () => {
  const s = await setup();
  const job = await addJob(s.db, { tech: s.t1, status: 'completed' });
  await as(s.db, s.mgr);
  const d = (await bill(s.db, { job })).rows[0];
  assert.equal(d.technician_id, s.t1);
  await s.db.query('update documents set technician_id=$1 where id=$2', [s.t2, d.id]);
  assert.equal((await rows(s.db, `select tech_day_summary($1, ${today}) as r`, [s.t1]))[0].r.collection_paise, 0);
  assert.equal((await rows(s.db, `select tech_day_summary($1, ${today}) as r`, [s.t2]))[0].r.collection_paise, 500000);
});

test('a technician\'s bill is always credited to themselves', async () => {
  const s = await setup();
  await as(s.db, s.t1);
  const d = (await bill(s.db, { tech: s.t2 })).rows[0];
  assert.equal(d.technician_id, s.t1);
  assert.equal(d.billed_by_role, 'technician');
});

test('telecallers can make bills and quotes and see their own', async () => {
  const s = await setup();
  await as(s.db, s.tele);
  await bill(s.db, { kind: 'invoice' });
  await bill(s.db, { kind: 'quotation' });
  assert.equal((await rows(s.db, 'select id from documents')).length, 2);
  assert.equal((await rows(s.db, `select billed_by_role from documents limit 1`))[0].billed_by_role, 'telecaller');
});

test('only the office edits a saved bill; the person who made it cannot change it later', async () => {
  const s = await setup();
  await as(s.db, s.t1);
  const d = (await bill(s.db)).rows[0];
  assert.equal((await s.db.query(`update documents set notes='x' where id=$1`, [d.id])).affectedRows, 0);
  await as(s.db, s.mgr);
  assert.equal((await s.db.query(`update documents set notes='fixed' where id=$1`, [d.id])).affectedRows, 1);
});

test('only the main admin deletes (moves to deleted); managers cannot; history is kept in the log', async () => {
  const s = await setup();
  await as(s.db, s.mgr);
  const d = (await bill(s.db)).rows[0];
  await assert.rejects(s.db.query(`update documents set deleted_at = now() where id=$1`, [d.id]));
  await as(s.db, s.admin);
  await s.db.query(`select remove_record('documents', $1)`, [d.id]);
  assert.equal((await rows(s.db, 'select id from documents where deleted_at is null')).length, 0);
  assert.equal((await rows(s.db, `select tech_day_summary($1, ${today}) as r`, [s.mgr]))[0].r.collection_paise, 0);
  const log = await rows(s.db, `select action, before, after from activity_log where table_name='documents' and row_id=$1 order by id`, [d.id]);
  assert.deepEqual(log.map((l) => l.action), ['insert', 'update']);
  assert.equal(log[1].before.deleted_at, null);
  assert.ok(log[1].after.deleted_at);
});

test('main admin can remove jobs, leads, expenses and customers the same way; others cannot', async () => {
  const s = await setup();
  const job = await addJob(s.db, { tech: s.t1 });
  await as(s.db, s.mgr);
  await assert.rejects(s.db.query(`select remove_record('jobs', $1)`, [job]));
  await as(s.db, s.admin);
  await s.db.query(`select remove_record('jobs', $1)`, [job]);
  assert.equal((await rows(s.db, 'select id from jobs where deleted_at is null')).length, 0);
  await assert.rejects(s.db.query(`select remove_record('profiles', $1)`, [s.t1]));
});

test('removing a user keeps their history but frees the username and stops sign-in', async () => {
  const s = await setup();
  await as(s.db, s.admin);
  await s.db.query(`select remove_user($1)`, [s.t1]);
  await asSuper(s.db);
  const p = (await rows(s.db, 'select username, active, deleted_at from profiles where id=$1', [s.t1]))[0];
  assert.equal(p.active, false);
  assert.ok(p.deleted_at);
  assert.notEqual(p.username, 'rahul');
  await as(s.db, s.admin);
  await assert.rejects(s.db.query(`select remove_user($1)`, [s.admin]));
  await as(s.db, s.mgr);
  await assert.rejects(s.db.query(`select remove_user($1)`, [s.t2]));
});

test('activity log can be read for any past date', async () => {
  const s = await setup();
  await asSuper(s.db);
  await s.db.query(`insert into activity_log(at, actor_id, action) values ('2024-03-05T06:00:00Z', $1, 'sign_in')`, [s.t1]);
  await as(s.db, s.admin);
  const r = await rows(s.db, `select action from activity_log where at >= '2024-03-04T18:30:00Z' and at < '2024-03-05T18:30:00Z'`);
  assert.deepEqual(r.map((x) => x.action), ['sign_in']);
});

test('the scheduler key exists and no signed-in user can read server settings', async () => {
  const s = await setup();
  await asSuper(s.db);
  assert.equal((await rows(s.db, `select length(value) as n from app_secrets where name='cron_token'`))[0].n, 64);
  await as(s.db, s.admin);
  await assert.rejects(s.db.query('select value from app_secrets'));
});

test('any telecaller books a job for a confirmed lead, with technician and time; it lands on that technician', async () => {
  const s = await setup();
  await asSuper(s.db);
  const l = (await s.db.query(`insert into leads(name, phone, telecaller_id) values ('Faseela','9847012345',$1) returning id`, [s.tele])).rows[0].id;
  const other = (await s.db.query(`insert into leads(name, phone) values ('Other','9847012000') returning id`)).rows[0].id;
  await as(s.db, s.tele);
  const techs = (await rows(s.db, 'select list_technicians() as r'))[0].r;
  assert.deepEqual(techs.map((t) => t.full_name).sort(), ['Anoop', 'Rahul']);
  await s.db.query(`select mark_called($1)`, [l]);
  await s.db.query(`select convert_lead($1, $2, '2026-12-24T05:00:00Z')`, [l, s.t1]);
  await s.db.query(`select convert_lead($1, null, null)`, [other]);
  await as(s.db, s.t1);
  await assert.rejects(s.db.query(`select convert_lead($1, $2, null)`, [other, s.t1]));
  await as(s.db, s.t1);
  const j = (await rows(s.db, 'select customer_name, scheduled_at from tech_jobs'))[0];
  assert.equal(j.customer_name, 'Faseela');
  assert.equal(new Date(j.scheduled_at).toISOString(), '2026-12-24T05:00:00.000Z');
});

test('tapping Call records the call time', async () => {
  const s = await setup();
  await asSuper(s.db);
  const l = (await s.db.query(`insert into leads(name, phone, telecaller_id) values ('A','9847012345',$1) returning id`, [s.tele])).rows[0].id;
  await as(s.db, s.tele);
  await s.db.query(`select mark_called($1)`, [l]);
  assert.ok((await rows(s.db, 'select last_called_at from leads'))[0].last_called_at);
  await as(s.db, s.t1);
  await assert.rejects(s.db.query(`select mark_called($1)`, [l]));
});
