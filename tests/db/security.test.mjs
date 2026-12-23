import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, as, asSuper, addUser, addJob, rows } from './harness.mjs';

async function setup() {
  const db = await freshDb();
  const admin = await addUser(db, { role: 'main_admin', username: 'fixermax.admin' });
  const mgrJobs = await addUser(db, { role: 'manager', sections: ['jobs'] });
  const mgrNone = await addUser(db, { role: 'manager', sections: [] });
  const tech1 = await addUser(db, { role: 'technician' });
  const tech2 = await addUser(db, { role: 'technician' });
  const tele1 = await addUser(db, { role: 'telecaller' });
  const tele2 = await addUser(db, { role: 'telecaller' });
  const job1 = await addJob(db, { tech: tech1 });
  const job2 = await addJob(db, { tech: tech2, name: 'Anil' });
  return { db, admin, mgrJobs, mgrNone, tech1, tech2, tele1, tele2, job1, job2 };
}

test('technician sees only their own jobs', async () => {
  const s = await setup();
  await as(s.db, s.tech1);
  const r = await rows(s.db, 'select id from tech_jobs');
  assert.deepEqual(r.map((x) => x.id), [s.job1]);
});

test('technician cannot edit jobs directly or move another technician\'s job', async () => {
  const s = await setup();
  await as(s.db, s.tech1);
  const upd = await s.db.query(`update jobs set status='billed' where id=$1`, [s.job1]);
  assert.equal(upd.affectedRows, 0);
  await assert.rejects(s.db.query(`select set_job_status($1,'accepted',null,null,null)`, [s.job2]));
});

test('manager without Jobs access sees no jobs; with it can create but never delete', async () => {
  const s = await setup();
  await as(s.db, s.mgrNone);
  assert.equal((await rows(s.db, 'select id from jobs')).length, 0);
  await as(s.db, s.mgrJobs);
  assert.equal((await rows(s.db, 'select id from jobs')).length, 2);
  await s.db.query(`insert into jobs(customer_name, customer_phone, technician_id) values ('New','9999999999',$1)`, [s.tech1]);
  const del = await s.db.query(`delete from jobs where id=$1`, [s.job1]);
  assert.equal(del.affectedRows, 0);
  await asSuper(s.db);
  assert.equal((await rows(s.db, 'select id from jobs where id=$1', [s.job1])).length, 1);
});

test('main admin can delete', async () => {
  const s = await setup();
  await as(s.db, s.admin);
  const del = await s.db.query(`delete from jobs where id=$1`, [s.job2]);
  assert.equal(del.affectedRows, 1);
});

test('telecallers share all leads, assigned or not', async () => {
  const s = await setup();
  await asSuper(s.db);
  await s.db.query(`insert into leads(name, phone, telecaller_id) values ('A','9847000001',$1),('B','9847000002',$2)`, [s.tele1, s.tele2]);
  await as(s.db, s.tele1);
  assert.deepEqual((await rows(s.db, 'select name from leads order by name')).map((x) => x.name), ['A', 'B']);
});

test('checking in twice the same day keeps one record', async () => {
  const s = await setup();
  await as(s.db, s.tech1);
  await s.db.query(`select check_in(8.56, 76.88, null)`);
  await s.db.query(`select check_in(8.57, 76.89, null)`);
  await asSuper(s.db);
  const r = await rows(s.db, 'select check_in_lat from attendance where user_id=$1', [s.tech1]);
  assert.equal(r.length, 1);
  assert.equal(Number(r[0].check_in_lat), 8.56);
});

test('repeating a status step keeps one event', async () => {
  const s = await setup();
  await as(s.db, s.tech1);
  await s.db.query(`select set_job_status($1,'accepted',null,null,null)`, [s.job1]);
  await s.db.query(`select set_job_status($1,'accepted',null,null,null)`, [s.job1]);
  await asSuper(s.db);
  assert.equal((await rows(s.db, `select 1 from job_events where job_id=$1 and status='accepted'`, [s.job1])).length, 1);
});

test('technician cannot skip from assigned to reached site', async () => {
  const s = await setup();
  await as(s.db, s.tech1);
  await assert.rejects(s.db.query(`select set_job_status($1,'reached_site',8.5,76.9,null)`, [s.job1]), /step/i);
});

test('required photos block the step until a photo is attached', async () => {
  const s = await setup();
  const job = await addJob(s.db, { tech: s.tech1, photosReached: true, status: 'accepted' });
  await as(s.db, s.tech1);
  await assert.rejects(s.db.query(`select set_job_status($1,'reached_site',8.5,76.9,null)`, [job]), /photo/i);
  await s.db.query(`insert into photos(owner_table, owner_id, step, path) values ('jobs',$1,'reached_site','2026/12/a.jpg')`, [job]);
  await s.db.query(`select set_job_status($1,'reached_site',8.5,76.9,null)`, [job]);
  await asSuper(s.db);
  assert.equal((await rows(s.db, 'select status from jobs where id=$1', [job]))[0].status, 'reached_site');
});

test('invoice numbers are consecutive and totals are worked out by the database', async () => {
  const s = await setup();
  await as(s.db, s.admin);
  const lines = JSON.stringify([{ description: 'Installation', unit: 'Per AC', qty: 1, ratePaise: 200000 }, { description: 'Pipe', unit: 'Per metre', qty: 3.5, ratePaise: 220000 }]);
  const a = await rows(s.db, `insert into documents(kind, customer_name, lines, total_paise) values ('invoice','Omega',$1, 1) returning number, total_paise, subtotal_paise`, [lines]);
  const b = await rows(s.db, `insert into documents(kind, customer_name, lines, gst_percent, total_paise) values ('invoice','Anil',$1, 18, 0) returning number, total_paise, gst_paise`, [lines]);
  const q = await rows(s.db, `insert into documents(kind, customer_name, lines, total_paise) values ('quotation','Omega',$1, 0) returning number`, [lines]);
  assert.equal(a[0].number, 'FXM-0001');
  assert.equal(b[0].number, 'FXM-0002');
  assert.equal(q[0].number, 'FXM-Q-0001');
  assert.equal(a[0].total_paise, 970000);
  assert.equal(b[0].gst_paise, 174600);
  assert.equal(b[0].total_paise, 1144600);
});

test('saving the same bill twice (double tap) is refused as a duplicate', async () => {
  const s = await setup();
  await as(s.db, s.admin);
  const key = '7a2d7c0e-1b6f-4c8a-9a51-0d8a3f1b2c3d';
  await s.db.query(`insert into documents(kind, customer_name, lines, total_paise, client_key) values ('invoice','Omega','[]',0,$1)`, [key]);
  await assert.rejects(s.db.query(`insert into documents(kind, customer_name, lines, total_paise, client_key) values ('invoice','Omega','[]',0,$1)`, [key]), /duplicate|unique/i);
});

test('technician bill for their completed job marks the job billed', async () => {
  const s = await setup();
  const job = await addJob(s.db, { tech: s.tech1, status: 'completed' });
  await as(s.db, s.tech1);
  await s.db.query(`insert into documents(kind, job_id, customer_name, lines, total_paise) values ('invoice',$1,'Omega','[]',0)`, [job]);
  await asSuper(s.db);
  assert.equal((await rows(s.db, 'select status from jobs where id=$1', [job]))[0].status, 'billed');
});

test('a disabled user sees nothing', async () => {
  const s = await setup();
  const gone = await addUser(s.db, { role: 'technician', active: false });
  await addJob(s.db, { tech: gone });
  await as(s.db, gone);
  assert.equal((await rows(s.db, 'select id from tech_jobs')).length, 0);
  assert.equal((await rows(s.db, 'select id from profiles')).length, 0);
  await assert.rejects(s.db.query(`select check_in(8.5, 76.9, null)`));
});

test('every change is written to the activity log with before and after', async () => {
  const s = await setup();
  await as(s.db, s.mgrJobs);
  await s.db.query(`update jobs set notes='Bring ladder' where id=$1`, [s.job1]);
  await asSuper(s.db);
  const r = await rows(s.db, `select actor_id, action, before->>'notes' b, after->>'notes' a from activity_log where table_name='jobs' and row_id=$1 and action='update'`, [s.job1]);
  assert.equal(r.length, 1);
  assert.equal(r[0].actor_id, s.mgrJobs);
  assert.equal(r[0].a, 'Bring ladder');
});

test('only the main admin can read the activity log, and nobody can edit it', async () => {
  const s = await setup();
  await as(s.db, s.mgrJobs);
  await s.db.query(`update jobs set notes='x' where id=$1`, [s.job1]);
  assert.equal((await rows(s.db, 'select id from activity_log')).length, 0);
  await as(s.db, s.admin);
  assert.ok((await rows(s.db, 'select id from activity_log')).length > 0);
  await assert.rejects(s.db.query(`update activity_log set action='hidden'`), /permission/i);
  await assert.rejects(s.db.query(`delete from activity_log`), /permission/i);
});

test('telecaller call outcomes set lead status and follow-up date', async () => {
  const s = await setup();
  await asSuper(s.db);
  const [l1] = await rows(s.db, `insert into leads(name, phone, telecaller_id) values ('A','9847000001',$1) returning id`, [s.tele1]);
  const [l2] = await rows(s.db, `insert into leads(name, phone, telecaller_id) values ('B','9847000002',$1) returning id`, [s.tele1]);
  await as(s.db, s.tele1);
  await s.db.query(`select record_call($1,'no_answer',null,'2026-12-22')`, [l1.id]);
  await s.db.query(`select record_call($1,'converted','Wants 2 ACs serviced',null)`, [l2.id]);
  const r = await rows(s.db, `select name, status, follow_up_on::text f from leads order by name`);
  assert.deepEqual(r.map((x) => [x.status, x.f]), [['follow_up', '2026-12-22'], ['converted', null]]);
  await assert.rejects(s.db.query(`select record_call($1,'rescheduled',null,null)`, [l1.id]), /date/i);
});
