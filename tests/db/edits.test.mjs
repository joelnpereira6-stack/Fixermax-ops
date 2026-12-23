import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, as, asSuper, addUser, addJob, rows } from './harness.mjs';

async function setup() {
  const db = await freshDb();
  const admin = await addUser(db, { role: 'main_admin', username: 'fixermax.admin' });
  const mgr = await addUser(db, { role: 'manager', sections: ['team', 'jobs', 'bills', 'leads'] });
  const mgrBills = await addUser(db, { role: 'manager', sections: ['bills'] });
  const t1 = await addUser(db, { role: 'technician', username: 'rahul' });
  const t2 = await addUser(db, { role: 'technician', username: 'anoop' });
  const tele = await addUser(db, { role: 'telecaller', username: 'divya' });
  const tele2 = await addUser(db, { role: 'telecaller', username: 'anu' });
  await asSuper(db); await db.query(`update profiles set full_name = initcap(username)`);
  return { db, admin, mgr, mgrBills, t1, t2, tele, tele2 };
}
const one = async (db, sql, p) => (await rows(db, sql, p))[0];
const step = (db, j, st) => db.query(`select set_job_status($1,$2,8.5,76.9,null)`, [j, st]);

test('office edits every job detail and reschedules; billed and cancelled jobs are locked', async () => {
  const s = await setup();
  const j = await addJob(s.db, { tech: s.t1 });
  await as(s.db, s.mgr);
  const r = await one(s.db, `select * from update_job($1, $2::jsonb)`, [j, JSON.stringify({ customer_name: 'Faseela K', customer_phone: '+91 98470 55555', address: 'TC 12/3, Pattom', map_url: 'https://maps.app.goo.gl/y', notes: 'Gas leak', scheduled_at: '2026-12-26T05:00:00Z' })]);
  assert.equal(r.customer_name, 'Faseela K');
  assert.equal(r.customer_phone, '9847055555');
  assert.equal(r.address, 'TC 12/3, Pattom');
  assert.equal(new Date(r.scheduled_at).toISOString(), '2026-12-26T05:00:00.000Z');
  await assert.rejects(s.db.query(`select update_job($1, '{"customer_phone":"12"}'::jsonb)`, [j]), 'bad phone');
  await assert.rejects(s.db.query(`select update_job($1, $2::jsonb)`, [j, JSON.stringify({ technician_id: s.tele })]), 'not a technician');
  await asSuper(s.db); await s.db.query(`update jobs set status='cancelled' where id=$1`, [j]);
  await as(s.db, s.mgr);
  await assert.rejects(s.db.query(`select update_job($1, '{"notes":"x"}'::jsonb)`, [j]));
  await as(s.db, s.t1);
  await assert.rejects(s.db.query(`select update_job($1, '{"notes":"x"}'::jsonb)`, [j]), 'technician cannot edit');
});

test('changing the technician on an accepted job restarts it for the new one', async () => {
  const s = await setup();
  const j = await addJob(s.db, { tech: s.t1 });
  await as(s.db, s.t1); await step(s.db, j, 'accepted');
  await as(s.db, s.admin);
  const r = await one(s.db, `select * from update_job($1, $2::jsonb)`, [j, JSON.stringify({ technician_id: s.t2 })]);
  assert.equal(r.technician_id, s.t2);
  assert.equal(r.status, 'assigned');
  await as(s.db, s.t2); await step(s.db, j, 'accepted');
});

test('office undoes a wrong step; restores a cancelled job at its last step', async () => {
  const s = await setup();
  const j = await addJob(s.db, { tech: s.t1 });
  await as(s.db, s.t1);
  await step(s.db, j, 'accepted'); await step(s.db, j, 'reached_site'); await step(s.db, j, 'completed');
  await assert.rejects(s.db.query(`select job_step_back($1)`, [j]), 'technician cannot undo');
  await as(s.db, s.mgr);
  assert.equal((await one(s.db, `select (job_step_back($1)).status`, [j])).status, 'reached_site');
  await as(s.db, s.t1); await step(s.db, j, 'completed');
  await as(s.db, s.mgr);
  await s.db.query(`select set_job_status($1,'cancelled',null,null,'test')`, [j]);
  assert.equal((await one(s.db, `select (restore_job($1)).status`, [j])).status, 'completed');
  await asSuper(s.db);
  assert.ok((await one(s.db, `select count(*)::int n from activity_log where action='job_step_back'`)).n >= 1);
});

test('telecaller changes a booking until the technician starts; then only the office', async () => {
  const s = await setup();
  await as(s.db, s.tele);
  const add = await one(s.db, `select add_lead('Meera', '9847033333', 'Kowdiar', 'Wants service') r`);
  assert.equal(add.r.existing, false);
  const again = await one(s.db, `select add_lead('Meera N', '+91 9847033333', null, null) r`);
  assert.equal(again.r.existing, true, 'same open number returns the existing lead');
  assert.equal(again.r.id, add.r.id);
  const job = await one(s.db, `select (convert_lead($1, $2, '2026-12-26T04:30:00Z')).id`, [add.r.id, s.t1]);
  await as(s.db, s.tele2);
  const r = await one(s.db, `select * from update_job($1, $2::jsonb)`, [job.id, JSON.stringify({ scheduled_at: '2026-12-27T09:30:00Z', technician_id: s.t2, address: 'Near temple' })]);
  assert.equal(r.technician_id, s.t2);
  await as(s.db, s.t2); await step(s.db, job.id, 'accepted');
  await as(s.db, s.tele2);
  await s.db.query(`select update_job($1, '{"scheduled_at":"2026-12-27T10:30:00Z"}'::jsonb)`, [job.id]);
  await assert.rejects(s.db.query(`select update_job($1, $2::jsonb)`, [job.id, JSON.stringify({ technician_id: s.t1 })]), 'accepted: tech change is office only');
  await as(s.db, s.t2); await step(s.db, job.id, 'reached_site');
  await as(s.db, s.tele2);
  await assert.rejects(s.db.query(`select update_job($1, '{"notes":"x"}'::jsonb)`, [job.id]), 'at site: office only');
  // a job not from a lead is office only
  const plain = await addJob(s.db, { tech: s.t1 });
  await as(s.db, s.tele);
  await assert.rejects(s.db.query(`select update_job($1, '{"notes":"x"}'::jsonb)`, [plain]));
});

test('edit a lead (name, phone, area, follow-up); only the office changes the owner', async () => {
  const s = await setup();
  await as(s.db, s.tele);
  const id = (await one(s.db, `select add_lead('Unknown', '9847044444', null, null) r`)).r.id;
  const l = await one(s.db, `select * from update_lead($1, $2::jsonb)`, [id, JSON.stringify({ name: 'Rajan', phone: '9847044445', area: 'Ulloor', follow_up_on: '2026-12-28' })]);
  assert.equal(l.name, 'Rajan');
  assert.equal(l.phone, '9847044445');
  assert.equal(l.status, 'follow_up');
  await asSuper(s.db);
  const c = await one(s.db, `select name, phone from customers where id=$1`, [l.customer_id]);
  assert.equal(c.name, 'Rajan');
  assert.equal(c.phone, '9847044445');
  await as(s.db, s.tele);
  await assert.rejects(s.db.query(`select update_lead($1, $2::jsonb)`, [id, JSON.stringify({ telecaller_id: s.tele2 })]));
  await as(s.db, s.mgr);
  assert.equal((await one(s.db, `select (update_lead($1, $2::jsonb)).telecaller_id t`, [id, JSON.stringify({ telecaller_id: s.tele2 })])).t, s.tele2);
  await as(s.db, s.t1);
  await assert.rejects(s.db.query(`select update_lead($1, '{"name":"x"}'::jsonb)`, [id]));
});

test('re-open: a booked lead whose job has not started cancels that job; at site is refused; done job stays', async () => {
  const s = await setup();
  await as(s.db, s.tele);
  const id = (await one(s.db, `select add_lead('Anil', '9847066666', null, null) r`)).r.id;
  const j1 = (await one(s.db, `select (convert_lead($1, $2, null)).id`, [id, s.t1])).id;
  await s.db.query(`select reopen_lead($1, null)`, [id]);
  await asSuper(s.db);
  assert.equal((await one(s.db, `select status from jobs where id=$1`, [j1])).status, 'cancelled');
  assert.equal((await one(s.db, `select status, converted_job_id from leads where id=$1`, [id])).converted_job_id, null);
  await as(s.db, s.tele);
  const j2 = (await one(s.db, `select (convert_lead($1, $2, null)).id`, [id, s.t1])).id;
  assert.notEqual(j2, j1, 'confirming again books a new job');
  await as(s.db, s.t1); await step(s.db, j2, 'accepted'); await step(s.db, j2, 'reached_site');
  await as(s.db, s.tele);
  await assert.rejects(s.db.query(`select reopen_lead($1, null)`, [id]), 'at site');
  await as(s.db, s.t1); await step(s.db, j2, 'completed');
  await as(s.db, s.tele);
  await s.db.query(`select reopen_lead($1, '2027-03-01')`, [id]);
  await asSuper(s.db);
  assert.equal((await one(s.db, `select status from jobs where id=$1`, [j2])).status, 'completed');
  // closed lead re-opens too
  await as(s.db, s.tele);
  await s.db.query(`select record_call($1, 'closed', null, null)`, [id]);
  assert.equal((await one(s.db, `select (reopen_lead($1, null)).status`, [id])).status, 'follow_up');
});

test('office changes a customer main phone (open lead and job follow); duplicate refused; telecaller cannot', async () => {
  const s = await setup();
  await as(s.db, s.tele);
  const id = (await one(s.db, `select add_lead('Bina', '9847077777', null, null) r`)).r.id;
  await as(s.db, s.admin);
  await s.db.query(`select add_lead('Other', '9847088888', null, null)`);
  const cid = (await one(s.db, `select customer_id from leads where id=$1`, [id])).customer_id;
  await assert.rejects(s.db.query(`select change_customer_phone($1, '9847088888')`, [cid]), 'taken');
  await s.db.query(`select change_customer_phone($1, '9847077770')`, [cid]);
  assert.equal((await one(s.db, `select phone from leads where id=$1`, [id])).phone, '9847077770');
  await as(s.db, s.tele);
  await assert.rejects(s.db.query(`select change_customer_phone($1, '9847077771')`, [cid]));
});

test('admin or Team manager checks someone in/out; the person gets a notice; others cannot', async () => {
  const s = await setup();
  await as(s.db, s.mgr);
  const todayIST = (await one(s.db, `select (now() at time zone 'Asia/Kolkata')::date d`)).d;
  const day = todayIST.toISOString().slice(0, 10);
  const at = (await one(s.db, `select (($1::date + time '00:01') at time zone 'Asia/Kolkata') t`, [day])).t;
  const a = await one(s.db, `select * from office_check_in($1, $2::date, $3)`, [s.t1, day, at]);
  assert.equal(a.checked_in_by, s.mgr);
  assert.equal(a.check_in_lat, null);
  await assert.rejects(s.db.query(`select office_check_in($1, $2::date, now())`, [s.t1, day]), 'twice');
  await assert.rejects(s.db.query(`select office_check_in($1, $2::date + 1, now())`, [s.t2, day]), 'future day');
  await as(s.db, s.t1);
  const n = await rows(s.db, `select title, body, seen_at from user_notices`);
  assert.equal(n.length, 1);
  assert.equal(n[0].title, 'You missed check-in');
  assert.match(n[0].body, / checked you in at 12:01 AM on \d\d\/12\/2026\. Please check in yourself next time\.$/);
  await s.db.query(`select mark_notice_seen((select id from user_notices limit 1))`);
  assert.ok((await one(s.db, `select seen_at from user_notices`)).seen_at);
  await s.db.query(`select check_out(8.5, 76.9, 1000)`); // they can still check out themselves
  await as(s.db, s.t2);
  assert.equal((await rows(s.db, `select id from user_notices`)).length, 0, 'notices are private');
  await assert.rejects(s.db.query(`select office_check_in($1, $2::date, now())`, [s.t2, day]));
  await as(s.db, s.mgrBills);
  await assert.rejects(s.db.query(`select office_check_in($1, $2::date, now())`, [s.t2, day]));
  // office check-out
  await as(s.db, s.t2); await s.db.query(`select check_in(8.5, 76.9, null)`);
  const open = (await one(s.db, `select id from attendance where user_id=$1`, [s.t2])).id;
  await as(s.db, s.admin);
  const out = await one(s.db, `select * from office_check_out($1, now(), 25000)`, [open]);
  assert.equal(out.checked_out_by, s.admin);
  assert.equal(out.cash_in_hand_paise, 25000);
  await assert.rejects(s.db.query(`select office_check_out($1, now(), 0)`, [open]), 'already out');
});

test('sales report: totals, days, months, technicians, items, payment modes; deleted bills left out', async () => {
  const s = await setup();
  await asSuper(s.db);
  const ins = (date, total, paid, mode, tech, lines) => s.db.query(
    `insert into documents(kind, customer_name, customer_phone, lines, doc_date, technician_id, paid_paise, payment_mode, payment_status)
     values ('invoice','C','9847000001',$1,$2,$3,$4,$5,$6) returning id`,
    [JSON.stringify(lines ?? [{ description: 'AC service', qty: 1, ratePaise: total }]), date, tech, paid, mode, paid >= total ? 'paid' : paid ? 'partly_paid' : 'unpaid']);
  await ins('2026-12-01', 80000, 80000, 'cash', s.t1);
  await ins('2026-12-01', 350000, 100000, 'upi', s.t2, [{ description: 'Gas refill', qty: 1, ratePaise: 300000 }, { description: 'AC service', qty: 1, ratePaise: 50000 }]);
  await ins('2026-12-15', 160000, 0, null, s.t1, [{ description: 'AC service', qty: 2, ratePaise: 80000 }]);
  const del = (await ins('2026-12-20', 999900, 0, null, s.t1)).rows[0].id;
  await s.db.query(`update documents set deleted_at = now() where id=$1`, [del]);
  await ins('2026-11-10', 50000, 50000, 'cash', s.t1);
  await as(s.db, s.mgrBills);
  const r = (await one(s.db, `select sales_report('2026-12-01', '2026-12-31') r`)).r;
  assert.equal(r.totals.bills, 3);
  assert.equal(r.totals.billed, 590000);
  assert.equal(r.totals.collected, 180000);
  assert.equal(r.totals.pending, 410000);
  assert.equal(r.previous.billed, 50000);
  assert.equal(r.by_day.length, 31);
  assert.equal(r.by_day[0].billed, 430000);
  assert.equal(r.by_day[14].bills, 1);
  assert.equal(r.by_month.length, 1);
  const svc = r.by_item.find((x) => x.item === 'AC service');
  assert.equal(Number(svc.qty), 4);
  assert.equal(Number(svc.amount), 290000);
  assert.equal(r.by_tech[0].name, 'Anoop');
  assert.equal(r.by_tech[1].billed, 240000);
  assert.equal(r.by_mode.find((x) => x.mode === 'upi').amount, 100000);
  const y = (await one(s.db, `select sales_report('2026-01-01', '2026-12-31') r`)).r;
  assert.equal(y.by_month.length, 12);
  assert.equal(y.by_day, null);
  await as(s.db, s.t1);
  await assert.rejects(s.db.query(`select sales_report('2026-12-01', '2026-12-31')`));
});

test('New job form: search finds open leads and customers; a job for a lead marks it Confirmed', async () => {
  const s = await setup();
  await as(s.db, s.tele);
  const id = (await one(s.db, `select add_lead('Suresh Kumar', '9847099999', 'Pattom', null) r`)).r.id;
  await as(s.db, s.mgr);
  const found = (await one(s.db, `select find_contacts('sures') r`)).r;
  assert.equal(found[0].kind, 'lead');
  assert.equal(found[0].id, id);
  assert.equal((await one(s.db, `select jsonb_array_length(find_contacts('99999')) n`)).n, 1);
  assert.equal((await one(s.db, `select jsonb_array_length(find_contacts('s')) n`)).n, 0, 'needs 2+ characters');
  const c = found[0].customer_id;
  await s.db.query(`insert into jobs(customer_name, customer_phone, lead_id, customer_id, technician_id) values ('Suresh Kumar','9847099999',$1,$2,$3)`, [id, c, s.t1]);
  const l = await one(s.db, `select status, converted_job_id from leads where id=$1`, [id]);
  assert.equal(l.status, 'converted');
  assert.ok(l.converted_job_id);
  const after = (await one(s.db, `select find_contacts('suresh') r`)).r;
  assert.equal(after[0].kind, 'customer', 'once booked, it shows as a customer');
  await as(s.db, s.tele);
  await assert.rejects(s.db.query(`select find_contacts('suresh')`));
});

test('alerts: admin or Team manager alerts one person or a group; they see it; others cannot send', async () => {
  const s = await setup();
  await as(s.db, s.mgr);
  assert.equal((await one(s.db, `select send_alert(array[$1]::uuid[], 'Please check in', 'You have not checked in yet') n`, [s.t1])).n, 1);
  assert.equal((await one(s.db, `select send_alert(array[$1,$2,$3]::uuid[], 'Team meeting at 6 PM', null) n`, [s.t1, s.t2, s.tele])).n, 3);
  await assert.rejects(s.db.query(`select send_alert(array[$1]::uuid[], '  ', null)`, [s.t1]), 'empty');
  await as(s.db, s.t1);
  const mine = await rows(s.db, `select title, kind from user_notices order by created_at`);
  assert.deepEqual(mine.map((x) => x.title), ['Please check in', 'Team meeting at 6 PM']);
  await assert.rejects(s.db.query(`select send_alert(array[$1]::uuid[], 'hi', null)`, [s.t2]), 'technician cannot send');
  await as(s.db, s.mgrBills);
  await assert.rejects(s.db.query(`select send_alert(array[$1]::uuid[], 'hi', null)`, [s.t2]), 'bills-only manager cannot send');
});

test('billed customers export: one row per customer, main admin only', async () => {
  const s = await setup();
  await asSuper(s.db);
  const ins = (name, phone, total, date, desc) => s.db.query(`insert into documents(kind, customer_name, customer_phone, lines, doc_date) values ('invoice',$1,$2,$3,$4)`,
    [name, phone, JSON.stringify([{ description: desc, qty: 1, ratePaise: total }]), date]);
  await ins('Faseela', '9847012345', 80000, '2026-12-02', 'AC service');
  await ins('Faseela', '+91 98470 12345', 300000, '2026-12-20', 'Gas refill');
  await ins('Rajan', '9746000111', 50000, '2026-12-05', 'AC service');
  await as(s.db, s.admin);
  const r = (await one(s.db, `select billed_customers('2026-12-01','2026-12-31') r`)).r;
  assert.equal(r.length, 2);
  const f = r.find((x) => x.phone === '9847012345');
  assert.equal(f.bills, 2);
  assert.equal(f.billed, 380000);
  assert.equal(f.last_bill, '2026-12-20');
  assert.match(f.services, /AC service/);
  assert.match(f.services, /Gas refill/);
  assert.equal((await one(s.db, `select count(*)::int n from activity_log where action='export_customers'`)).n, 1, 'export is logged');
  await as(s.db, s.mgr);
  await assert.rejects(s.db.query(`select billed_customers('2026-12-01','2026-12-31')`));
});

test('lead page shows its bookings to lead workers only', async () => {
  const s = await setup();
  await as(s.db, s.tele);
  const id = (await one(s.db, `select add_lead('Joy', '9847012121', null, null) r`)).r.id;
  await s.db.query(`select convert_lead($1, $2, '2026-12-26T04:30:00Z')`, [id, s.t1]);
  await as(s.db, s.tele2);
  const b = (await one(s.db, `select lead_bookings($1) r`, [id])).r;
  assert.equal(b.length, 1);
  assert.equal(b[0].technician_name, 'Rahul');
  assert.equal(b[0].current, true);
  await as(s.db, s.t1);
  await assert.rejects(s.db.query(`select lead_bookings($1)`, [id]));
});
