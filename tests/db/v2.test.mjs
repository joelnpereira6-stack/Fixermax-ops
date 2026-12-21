import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, as, asSuper, addUser, addJob, rows } from './harness.mjs';

async function setup() {
  const db = await freshDb();
  const admin = await addUser(db, { role: 'main_admin', username: 'fixermax.admin' });
  const mgrExp = await addUser(db, { role: 'manager', sections: ['expenses', 'team'] });
  const mgrNone = await addUser(db, { role: 'manager', sections: ['jobs'] });
  const tech1 = await addUser(db, { role: 'technician' });
  const tech2 = await addUser(db, { role: 'technician' });
  const tele1 = await addUser(db, { role: 'telecaller' });
  return { db, admin, mgrExp, mgrNone, tech1, tech2, tele1 };
}
const addExpense = (db, f) => db.query(
  `insert into expenses(user_id, category, amount_paise, paid_by, note, company) values ($1,$2,$3,$4,$5,$6) returning *`,
  [f.user ?? null, f.category ?? 'petrol', f.amount ?? 25000, f.paidBy ?? 'cash', f.note ?? null, f.company ?? false]);

// ---------- expenses ----------
test('technician records own expenses and sees only their own', async () => {
  const s = await setup();
  await as(s.db, s.tech1);
  await addExpense(s.db, { user: s.tech1, category: 'petrol', amount: 30000 });
  await addExpense(s.db, { user: s.tech1, category: 'purchase', amount: 120000 });
  await as(s.db, s.tech2);
  await addExpense(s.db, { user: s.tech2, category: 'other', amount: 5000 });
  assert.equal((await rows(s.db, 'select id from expenses')).length, 1);
  await as(s.db, s.tech1);
  assert.equal((await rows(s.db, 'select id from expenses')).length, 2);
});

test('technician cannot record an expense for someone else or as a company purchase', async () => {
  const s = await setup();
  await as(s.db, s.tech1);
  await assert.rejects(addExpense(s.db, { user: s.tech2 }));
  await assert.rejects(addExpense(s.db, { user: null, company: true }));
});

test('amount must be more than zero and the type must be known', async () => {
  const s = await setup();
  await as(s.db, s.tech1);
  await assert.rejects(addExpense(s.db, { user: s.tech1, amount: 0 }));
  await assert.rejects(addExpense(s.db, { user: s.tech1, category: 'food-party' }));
});

test('manager with Expenses access sees everyone and can add company purchases; without it sees none', async () => {
  const s = await setup();
  await as(s.db, s.tech1);
  await addExpense(s.db, { user: s.tech1 });
  await as(s.db, s.mgrExp);
  await addExpense(s.db, { user: null, company: true, category: 'purchase', amount: 900000, note: 'Copper pipe stock' });
  assert.equal((await rows(s.db, 'select id from expenses')).length, 2);
  await as(s.db, s.mgrNone);
  assert.equal((await rows(s.db, 'select id from expenses')).length, 0);
  await assert.rejects(addExpense(s.db, { user: null, company: true }));
});

test('only the main admin deletes expenses, and changes are logged', async () => {
  const s = await setup();
  await as(s.db, s.tech1);
  const e = (await addExpense(s.db, { user: s.tech1 })).rows[0];
  assert.equal((await s.db.query('delete from expenses where id=$1', [e.id])).affectedRows, 0);
  await as(s.db, s.mgrExp);
  assert.equal((await s.db.query('delete from expenses where id=$1', [e.id])).affectedRows, 0);
  await as(s.db, s.admin);
  assert.equal((await s.db.query('delete from expenses where id=$1', [e.id])).affectedRows, 1);
  const log = await rows(s.db, `select action from activity_log where table_name='expenses' order by id`);
  assert.deepEqual(log.map((l) => l.action), ['insert', 'delete']);
});

test('a bill photo can be attached to an expense', async () => {
  const s = await setup();
  await as(s.db, s.tech1);
  const e = (await addExpense(s.db, { user: s.tech1 })).rows[0];
  await s.db.query(`insert into photos(owner_table, owner_id, step, path) values ('expenses',$1,'bill','expenses/x.jpg')`, [e.id]);
  assert.equal((await rows(s.db, `select id from photos where owner_table='expenses'`)).length, 1);
});

// ---------- check-out with cash in hand ----------
test('check-out needs the cash in hand and stores it', async () => {
  const s = await setup();
  await as(s.db, s.tech1);
  await s.db.query('select check_in(8.5, 76.9, null)');
  await assert.rejects(s.db.query('select check_out(8.5, 76.9, null)'));
  await assert.rejects(s.db.query('select check_out(8.5, 76.9, -10)'));
  await s.db.query('select check_out(8.5, 76.9, 154000)');
  const a = await rows(s.db, 'select cash_in_hand_paise, check_out_at from attendance');
  assert.equal(a[0].cash_in_hand_paise, 154000);
  assert.ok(a[0].check_out_at);
});

// ---------- route points ----------
test('route points are saved only between check-in and check-out', async () => {
  const s = await setup();
  await as(s.db, s.tech1);
  const before = await rows(s.db, `select add_points('[{"lat":8.5,"lng":76.9,"at":"2026-01-01T00:00:00Z"}]'::jsonb) as n`);
  assert.equal(before[0].n, 0);
  await s.db.query('select check_in(8.5, 76.9, null)');
  const now = new Date().toISOString();
  const r = await rows(s.db, `select add_points($1::jsonb) as n`, [JSON.stringify([{ lat: 8.51, lng: 76.91, at: now, accuracy: 12 }, { lat: 8.52, lng: 76.92, at: now }])]);
  assert.equal(r[0].n, 2);
  await s.db.query('select check_out(8.5, 76.9, 0)');
  const after = await rows(s.db, `select add_points($1::jsonb) as n`, [JSON.stringify([{ lat: 8.6, lng: 77, at: new Date(Date.now() + 60000).toISOString() }])]);
  assert.equal(after[0].n, 0);
});

test('bad points (impossible coordinates) are ignored', async () => {
  const s = await setup();
  await as(s.db, s.tech1);
  await s.db.query('select check_in(8.5, 76.9, null)');
  const r = await rows(s.db, `select add_points($1::jsonb) as n`, [JSON.stringify([{ lat: 200, lng: 76.9, at: new Date().toISOString() }])]);
  assert.equal(r[0].n, 0);
});

test('route is visible to its technician and Team access, not to other technicians', async () => {
  const s = await setup();
  await as(s.db, s.tech1);
  await s.db.query('select check_in(8.5, 76.9, null)');
  await s.db.query(`select add_points($1::jsonb)`, [JSON.stringify([{ lat: 8.51, lng: 76.91, at: new Date().toISOString() }])]);
  assert.equal((await rows(s.db, 'select id from location_points')).length, 1);
  await as(s.db, s.tech2);
  assert.equal((await rows(s.db, 'select id from location_points')).length, 0);
  await as(s.db, s.mgrExp);
  assert.equal((await rows(s.db, 'select id from location_points')).length, 1);
  await as(s.db, s.mgrNone);
  assert.equal((await rows(s.db, 'select id from location_points')).length, 0);
});

test('nobody can insert route points directly, bypassing the check-in rule', async () => {
  const s = await setup();
  await as(s.db, s.tech1);
  await assert.rejects(s.db.query(`insert into location_points(user_id, at, lat, lng) values ($1, now(), 8.5, 76.9)`, [s.tech1]));
});

// ---------- customers ----------
const addLead = async (db, f) => { await asSuper(db); return (await db.query(`insert into leads(name, phone, telecaller_id) values ($1,$2,$3) returning id, customer_id`, [f.name ?? 'Omega', f.phone ?? '9847012345', f.tele ?? null])).rows[0]; };

test('every lead gets a customer profile, matched by phone number', async () => {
  const s = await setup();
  const a = await addLead(s.db, { phone: '+91 98470 12345' });
  const b = await addLead(s.db, { phone: '9847012345', name: 'Omega Office' });
  assert.ok(a.customer_id);
  assert.equal(a.customer_id, b.customer_id);
  assert.equal((await rows(s.db, 'select id, phone from customers')).length, 1);
  assert.equal((await rows(s.db, 'select phone from customers'))[0].phone, '9847012345');
});

test('telecaller fills customer details on their own lead; details carry to the job', async () => {
  const s = await setup();
  const l = await addLead(s.db, { tele: s.tele1 });
  await as(s.db, s.tele1);
  await s.db.query(`select update_customer($1, $2::jsonb)`, [l.customer_id, JSON.stringify({
    email: 'omega@example.com', address: 'TC 12/345, Kazhakuttam', area: 'Kazhakuttam', map_url: 'https://maps.app.goo.gl/abc',
    first_service_on: '2025-04-10', first_service_amount_paise: 250000, ac_units: '2 x 1.5T split (LG)', notes: 'Call after 5pm' })]);
  await as(s.db, s.admin);
  const c = (await rows(s.db, 'select * from customers'))[0];
  assert.equal(c.email, 'omega@example.com');
  assert.equal(c.first_service_amount_paise, 250000);
  await s.db.query(`select convert_lead($1, $2, null)`, [l.id, s.tech1]);
  const job = (await rows(s.db, 'select address, map_url, customer_id from jobs'))[0];
  assert.equal(job.address, 'TC 12/345, Kazhakuttam');
  assert.equal(job.map_url, 'https://maps.app.goo.gl/abc');
  assert.equal(job.customer_id, l.customer_id);
});

test('unknown fields are ignored and a telecaller cannot edit a customer that is not theirs', async () => {
  const s = await setup();
  const mine = await addLead(s.db, { tele: s.tele1 });
  const other = await addLead(s.db, { phone: '9000000000' });
  await as(s.db, s.tele1);
  await s.db.query(`select update_customer($1, '{"phone":"1111111111","email":"a@b.c"}'::jsonb)`, [mine.customer_id]);
  await as(s.db, s.admin);
  assert.equal((await rows(s.db, 'select phone from customers where id=$1', [mine.customer_id]))[0].phone, '9847012345');
  await as(s.db, s.tele1);
  await assert.rejects(s.db.query(`select update_customer($1, '{"email":"x@y.z"}'::jsonb)`, [other.customer_id]));
});

test('a job created by admin links to the existing customer by phone', async () => {
  const s = await setup();
  const l = await addLead(s.db, {});
  await as(s.db, s.admin);
  await s.db.query(`insert into jobs(customer_name, customer_phone, technician_id) values ('Omega', '98470 12345', $1)`, [s.tech1]);
  assert.equal((await rows(s.db, 'select customer_id from jobs'))[0].customer_id, l.customer_id);
});

test('customer report lists services with work, location and photos, plus bills and calls', async () => {
  const s = await setup();
  const l = await addLead(s.db, { tele: s.tele1 });
  await as(s.db, s.tele1);
  await s.db.query(`select record_call($1, 'converted', 'Wants service', null)`, [l.id]);
  await as(s.db, s.admin);
  const job = (await rows(s.db, `select (convert_lead($1, $2, null)).id as id`, [l.id, s.tech1]))[0].id;
  await as(s.db, s.tech1);
  await s.db.query(`select set_job_status($1,'accepted',8.5,76.9,null)`, [job]);
  await s.db.query(`select set_job_status($1,'reached_site',8.51,76.91,null)`, [job]);
  await s.db.query(`insert into photos(owner_table, owner_id, step, path) values ('jobs',$1,'reached_site','jobs/a.jpg')`, [job]);
  await s.db.query(`select set_job_status($1,'completed',8.51,76.91,null,'["Gas top-up"]'::jsonb,'Cleaned filters',null)`, [job]);
  await s.db.query(`insert into documents(kind, job_id, customer_name, lines) values ('invoice',$1,'Omega','[{"name":"Service","qty":1,"ratePaise":150000}]')`, [job]);
  await as(s.db, s.tele1);
  const r = (await rows(s.db, `select customer_report($1) as r`, [l.customer_id]))[0].r;
  assert.equal(r.customer.phone, '9847012345');
  assert.equal(r.jobs.length, 1);
  assert.deepEqual(r.jobs[0].work_done, ['Gas top-up']);
  assert.equal(r.jobs[0].reached.lat, 8.51);
  assert.equal(r.jobs[0].photos.length, 1);
  assert.equal(r.bills[0].total_paise, 150000);
  assert.equal(r.total_billed_paise, 150000);
  assert.equal(r.calls.length, 1);
});

test('technicians cannot open customer profiles', async () => {
  const s = await setup();
  const l = await addLead(s.db, {});
  await as(s.db, s.tech1);
  assert.equal((await rows(s.db, 'select id from customers')).length, 0);
  await assert.rejects(s.db.query(`select customer_report($1)`, [l.customer_id]));
});

// ---------- technician sees customer contact for 24 hours only ----------
test('technician sees the customer phone while working and for 24 hours after completing', async () => {
  const s = await setup();
  const job = await addJob(s.db, { tech: s.tech1 });
  await as(s.db, s.tech1);
  assert.equal((await rows(s.db, 'select customer_phone from tech_jobs'))[0].customer_phone, '9847012345');
  for (const st of ['accepted', 'reached_site', 'completed']) await s.db.query(`select set_job_status($1,$2,8.5,76.9,null)`, [job, st]);
  assert.equal((await rows(s.db, 'select customer_phone from tech_jobs'))[0].customer_phone, '9847012345');
  await asSuper(s.db);
  await s.db.query(`update jobs set closed_at = now() - interval '25 hours' where id=$1`, [job]);
  await as(s.db, s.tech1);
  const r = (await rows(s.db, 'select customer_name, customer_phone, address, status from tech_jobs'))[0];
  assert.equal(r.customer_phone, null);
  assert.equal(r.customer_name, 'Omega');
  assert.equal(r.status, 'completed');
});

test('technician cannot read the jobs table directly (where the phone is kept)', async () => {
  const s = await setup();
  await addJob(s.db, { tech: s.tech1 });
  await as(s.db, s.tech1);
  assert.equal((await rows(s.db, 'select id from jobs')).length, 0);
  assert.equal((await rows(s.db, 'select id from tech_jobs')).length, 1);
});

test('technician bills disappear from their list after 24 hours; admin still sees them', async () => {
  const s = await setup();
  const job = await addJob(s.db, { tech: s.tech1, status: 'completed' });
  await as(s.db, s.tech1);
  await s.db.query(`insert into documents(kind, job_id, customer_name, customer_phone, lines) values ('invoice',$1,'Omega','9847012345','[]')`, [job]);
  assert.equal((await rows(s.db, 'select id from documents')).length, 1);
  await asSuper(s.db);
  await s.db.query(`update documents set created_at = now() - interval '25 hours'`);
  await as(s.db, s.tech1);
  assert.equal((await rows(s.db, 'select id from documents')).length, 0);
  await as(s.db, s.admin);
  assert.equal((await rows(s.db, 'select id from documents')).length, 1);
});

test('technician still sees their job steps (history) after the job is closed', async () => {
  const s = await setup();
  const job = await addJob(s.db, { tech: s.tech1 });
  await as(s.db, s.tech1);
  await s.db.query(`select set_job_status($1,'accepted',8.5,76.9,null)`, [job]);
  assert.equal((await rows(s.db, 'select id from job_events')).length, 1);
});

// ---------- app versions ----------
test('signed-in users can read the latest app version; nobody signed in can add one', async () => {
  const s = await setup();
  await asSuper(s.db);
  await s.db.query(`insert into app_versions(version_code, version_name, apk_url) values (2, '1.0.2', 'https://x/app.apk')`);
  await as(s.db, s.tech1);
  const v = await rows(s.db, 'select version_code from app_versions order by version_code desc limit 1');
  assert.equal(v[0].version_code, 2);
  await assert.rejects(s.db.query(`insert into app_versions(version_code, version_name, apk_url) values (3, 'x', 'y')`));
});

// ---------- daily collection per technician ----------
test('day summary adds up the technician\'s bills, jobs done, expenses and cash in hand', async () => {
  const s = await setup();
  const j1 = await addJob(s.db, { tech: s.tech1, status: 'completed' });
  const j2 = await addJob(s.db, { tech: s.tech1, status: 'completed', name: 'Anil' });
  const j3 = await addJob(s.db, { tech: s.tech2, status: 'completed', name: 'Other' });
  await as(s.db, s.tech1);
  await s.db.query('select check_in(8.5, 76.9, null)');
  await s.db.query(`insert into documents(kind, job_id, customer_name, lines) values ('invoice',$1,'Omega','[{"name":"Service","qty":1,"ratePaise":250000}]')`, [j1]);
  await addExpense(s.db, { user: s.tech1, amount: 20000 });
  await s.db.query('select check_out(8.5, 76.9, 230000)');
  await as(s.db, s.admin);
  // admin bills technician 1's second job; it still counts for technician 1
  await s.db.query(`insert into documents(kind, job_id, customer_name, lines) values ('invoice',$1,'Anil','[{"name":"Gas","qty":1,"ratePaise":200000}]')`, [j2]);
  await s.db.query(`insert into documents(kind, job_id, customer_name, lines) values ('invoice',$1,'Other','[{"name":"Gas","qty":1,"ratePaise":999900}]')`, [j3]);
  await s.db.query(`insert into documents(kind, customer_name, lines) values ('quotation','Q','[{"name":"Quote","qty":1,"ratePaise":500000}]')`);
  await as(s.db, s.tech1);
  const me = (await rows(s.db, `select tech_day_summary(auth.uid(), (now() at time zone 'Asia/Kolkata')::date) as r`))[0].r;
  assert.equal(me.collection_paise, 450000);
  assert.equal(me.bills, 2);
  assert.equal(me.expenses_paise, 20000);
  assert.equal(me.cash_in_hand_paise, 230000);
});

test('a technician cannot read another technician\'s day; Team access can see everyone', async () => {
  const s = await setup();
  await as(s.db, s.tech1);
  await assert.rejects(s.db.query(`select tech_day_summary($1, current_date)`, [s.tech2]));
  await as(s.db, s.mgrExp);
  const all = (await rows(s.db, `select team_day_summary((now() at time zone 'Asia/Kolkata')::date) as r`))[0].r;
  assert.equal(all.length, 2);
  assert.ok(all.every((x) => 'collection_paise' in x && 'full_name' in x));
  await as(s.db, s.mgrNone);
  await assert.rejects(s.db.query(`select team_day_summary(current_date)`));
});

// ---------- advances and month report ----------
test('manager with Team access records an advance; technician sees only their own; only main admin deletes', async () => {
  const s = await setup();
  await as(s.db, s.mgrExp);
  const a = (await s.db.query(`insert into advances(user_id, amount_paise, note) values ($1, 200000, 'Festival') returning id`, [s.tech1])).rows[0];
  await as(s.db, s.mgrNone);
  await assert.rejects(s.db.query(`insert into advances(user_id, amount_paise) values ($1, 1000)`, [s.tech1]));
  assert.equal((await rows(s.db, 'select id from advances')).length, 0);
  await as(s.db, s.tech1);
  assert.equal((await rows(s.db, 'select id from advances')).length, 1);
  await assert.rejects(s.db.query(`insert into advances(user_id, amount_paise) values ($1, 1000)`, [s.tech1]));
  await as(s.db, s.tech2);
  assert.equal((await rows(s.db, 'select id from advances')).length, 0);
  await as(s.db, s.mgrExp);
  assert.equal((await s.db.query('delete from advances where id=$1', [a.id])).affectedRows, 0);
  await as(s.db, s.admin);
  assert.equal((await s.db.query('delete from advances where id=$1', [a.id])).affectedRows, 1);
});

test('month report marks worked days and totals collection, advances and expenses', async () => {
  const s = await setup();
  const job = await addJob(s.db, { tech: s.tech1, status: 'completed' });
  await as(s.db, s.tech1);
  await s.db.query('select check_in(8.5, 76.9, null)');
  await s.db.query(`insert into documents(kind, job_id, customer_name, lines) values ('invoice',$1,'Omega','[{"name":"S","qty":1,"ratePaise":420000}]')`, [job]);
  await addExpense(s.db, { user: s.tech1, amount: 15000 });
  await as(s.db, s.admin);
  await s.db.query(`insert into advances(user_id, amount_paise) values ($1, 100000)`, [s.tech1]);
  const r = (await rows(s.db, `select tech_month_summary($1, (now() at time zone 'Asia/Kolkata')::date) as r`, [s.tech1]))[0].r;
  const today = r.days.find((d) => d.worked);
  assert.ok(today);
  assert.equal(r.days.filter((d) => d.worked).length, 1);
  assert.equal(r.totals.worked_days, 1);
  assert.equal(r.totals.collection_paise, 420000);
  assert.equal(r.totals.advances_paise, 100000);
  assert.equal(r.totals.expenses_paise, 15000);
  assert.equal(today.collection_paise, 420000);
  assert.equal(r.advances.length, 1);
  await as(s.db, s.tech2);
  await assert.rejects(s.db.query(`select tech_month_summary($1, current_date)`, [s.tech1]));
});

// ---------- importing leads from a spreadsheet ----------
test('import adds leads and fills empty customer details without overwriting saved ones', async () => {
  const s = await setup();
  const existing = await addLead(s.db, { phone: '9847012345' });
  await as(s.db, s.admin);
  await s.db.query(`select update_customer($1, '{"email":"kept@example.com"}'::jsonb)`, [existing.customer_id]);
  const rows_ = [
    { name: 'Anil', phone: '9847012345', area: 'Kowdiar', email: 'new@example.com', map_url: 'https://maps.app.goo.gl/x', address: 'TC 1/2', notes: 'Hot lead' },
    { name: 'Meera', phone: '9847012346', area: 'Pattom', email: null, map_url: null, address: null, notes: null },
  ];
  const n = (await rows(s.db, `select import_leads($1::jsonb, $2, 'Instagram') as n`, [JSON.stringify(rows_), s.tele1]))[0].n;
  assert.equal(n, 2);
  const c = (await rows(s.db, `select email, map_url, address, area from customers where phone='9847012345'`))[0];
  assert.equal(c.email, 'kept@example.com');
  assert.equal(c.map_url, 'https://maps.app.goo.gl/x');
  assert.equal(c.address, 'TC 1/2');
  const leads = await rows(s.db, `select name, source, telecaller_id from leads where source='Instagram' order by name`);
  assert.deepEqual(leads.map((l) => l.name), ['Anil', 'Meera']);
  assert.ok(leads.every((l) => l.telecaller_id === s.tele1));
});

test('only people with Leads access can import', async () => {
  const s = await setup();
  await as(s.db, s.tele1);
  await assert.rejects(s.db.query(`select import_leads('[{"name":"x","phone":"9847012345"}]'::jsonb, null, null)`));
});

test('server-only settings cannot be read by any signed-in user, not even the main admin', async () => {
  const s = await setup();
  await asSuper(s.db);
  await s.db.query(`insert into app_secrets(name, value) values ('publish_token', 'x')`);
  for (const u of [s.admin, s.tech1]) {
    await as(s.db, u);
    await assert.rejects(s.db.query('select value from app_secrets'));
  }
});
