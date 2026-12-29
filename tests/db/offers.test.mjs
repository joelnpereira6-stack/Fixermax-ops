import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, as, asSuper, addUser, rows } from './harness.mjs';

async function setup() {
  const db = await freshDb();
  const admin = await addUser(db, { role: 'main_admin', username: 'fixermax.admin' });
  const mgr = await addUser(db, { role: 'manager', sections: ['leads'] });
  const mgrNoLeads = await addUser(db, { role: 'manager', sections: ['bills'] });
  const tech = await addUser(db, { role: 'technician' });
  const tele1 = await addUser(db, { role: 'telecaller' });
  const tele2 = await addUser(db, { role: 'telecaller' });
  await as(db, admin);
  await db.query(`select import_leads('[{"name":"Anil","phone":"9847012345"},{"name":"Meera","phone":"9847012346"}]'::jsonb, null, 'Sheet')`);
  const [a, b] = (await rows(db, `select id from leads order by phone`)).map((r) => r.id);
  await as(db, mgr);
  const offer = (await rows(db, `insert into offers(title, message) values ('New Year', 'Hi {name}, 20% off') returning id`))[0].id;
  return { db, admin, mgr, mgrNoLeads, tech, tele1, tele2, a, b, offer };
}
const mark = async (s, offer, lead, again = false) => (await rows(s.db, `select mark_offer_sent($1,$2,$3) r`, [offer, lead, again]))[0].r;

test('office saves offers, telecallers only use them, others see nothing', async () => {
  const s = await setup();
  await as(s.db, s.tele1);
  assert.equal((await rows(s.db, `select id from offers`)).length, 1);
  await assert.rejects(s.db.query(`insert into offers(title, message) values ('X', 'y')`));
  assert.equal((await s.db.query(`update offers set title = 'Hacked'`)).affectedRows, 0);
  for (const u of [s.tech, s.mgrNoLeads]) {
    await as(s.db, u);
    assert.equal((await rows(s.db, `select id from offers`)).length, 0);
    assert.equal((await rows(s.db, `select id from offer_sends`)).length, 0);
    await assert.rejects(mark(s, s.offer, s.a), /Not allowed/);
    await assert.rejects(s.db.query(`select set_no_marketing($1, true)`, [s.a]), /Not allowed/);
  }
});

test('an offer needs a message or a poster', async () => {
  const s = await setup();
  await assert.rejects(s.db.query(`insert into offers(title, message) values ('Empty', ' ')`));
  await s.db.query(`insert into offers(title, poster_path) values ('Poster only', '2026/12/x.jpg')`);
});

test('the same number gets an offer once, even from two telecallers, unless sent again on purpose', async () => {
  const s = await setup();
  await as(s.db, s.tele1);
  assert.deepEqual(await mark(s, s.offer, s.a), { already: false });
  await as(s.db, s.tele2);
  assert.deepEqual(await mark(s, s.offer, s.a), { already: true });
  assert.equal((await rows(s.db, `select by_user from offer_sends`))[0].by_user, s.tele1);
  assert.deepEqual(await mark(s, s.offer, s.a, true), { already: false });
  assert.equal((await rows(s.db, `select by_user from offer_sends`)).length, 1);
  const l = (await rows(s.db, `select last_offer_title, last_offer_at, status from leads where id=$1`, [s.a]))[0];
  assert.equal(l.last_offer_title, 'New Year');
  assert.ok(l.last_offer_at);
  assert.equal(l.status, 'new', 'sending an offer must not count as a call');
  const h = (await rows(s.db, `select lead_offers($1) h`, [s.a]))[0].h;
  assert.equal(h.length, 1);
  assert.equal(h[0].title, 'New Year');
});

test('"not sent" undoes your own send only, and restores the lead', async () => {
  const s = await setup();
  await as(s.db, s.tele1);
  await mark(s, s.offer, s.a);
  await as(s.db, s.tele2);
  await s.db.query(`select unmark_offer_sent($1,$2)`, [s.offer, s.a]);
  assert.equal((await rows(s.db, `select id from offer_sends`)).length, 1);
  await as(s.db, s.tele1);
  await s.db.query(`select unmark_offer_sent($1,$2)`, [s.offer, s.a]);
  assert.equal((await rows(s.db, `select id from offer_sends`)).length, 0);
  assert.equal((await rows(s.db, `select last_offer_at from leads where id=$1`, [s.a]))[0].last_offer_at, null);
});

test('don\'t message blocks offers and follows the phone number to new leads', async () => {
  const s = await setup();
  await as(s.db, s.tele1);
  await s.db.query(`select set_no_marketing($1, true)`, [s.a]);
  await assert.rejects(mark(s, s.offer, s.a), /asked not to get offers/);
  await assert.rejects(mark(s, s.offer, s.a, true), /asked not to get offers/);
  assert.deepEqual(await mark(s, s.offer, s.b), { already: false });
  await s.db.query(`select record_call($1, 'closed', null, null)`, [s.a]);
  const again = (await rows(s.db, `select add_lead('Anil', '9847012345', null, null) r`))[0].r;
  assert.equal(again.existing, false);
  assert.equal((await rows(s.db, `select no_marketing from leads where id=$1`, [again.id]))[0].no_marketing, true);
  await s.db.query(`select set_no_marketing($1, false)`, [again.id]);
  assert.equal((await rows(s.db, `select id from leads where no_marketing`)).length, 0);
});

test('only the main admin deletes an offer; its history stays', async () => {
  const s = await setup();
  await as(s.db, s.tele1);
  await mark(s, s.offer, s.a);
  await as(s.db, s.mgr);
  await assert.rejects(s.db.query(`select remove_offer($1)`, [s.offer]), /main admin/);
  await assert.rejects(s.db.query(`update offers set deleted_at = now() where id=$1`, [s.offer]));
  await as(s.db, s.admin);
  await s.db.query(`select remove_offer($1)`, [s.offer]);
  await as(s.db, s.tele1);
  assert.equal((await rows(s.db, `select id from offers`)).length, 0);
  assert.equal((await rows(s.db, `select lead_offers($1) h`, [s.a]))[0].h.length, 1);
  await assert.rejects(mark(s, s.offer, s.b), /removed/);
});

test('nobody can write send history directly', async () => {
  const s = await setup();
  await as(s.db, s.admin);
  await assert.rejects(s.db.query(`insert into offer_sends(offer_id, lead_id, phone) values ($1,$2,'9847012345')`, [s.offer, s.a]));
  await asSuper(s.db);
});
