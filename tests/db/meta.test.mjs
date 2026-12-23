import { test } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, as, asSuper, addUser, rows } from './harness.mjs';

async function setup() {
  const db = await freshDb();
  const admin = await addUser(db, { role: 'main_admin', username: 'fixermax.admin' });
  const t1 = await addUser(db, { role: 'telecaller', username: 'tele.a' });
  const t2 = await addUser(db, { role: 'telecaller', username: 'tele.b' });
  const off = await addUser(db, { role: 'telecaller', username: 'tele.off', active: false });
  const tech = await addUser(db, { role: 'technician' });
  const mgr = await addUser(db, { role: 'manager', sections: ['leads'] });
  return { db, admin, t1, t2, off, tech, mgr };
}
const lead = (id, extra = {}) => ({
  meta_lead_id: id, created_time: '2026-12-23T09:51:00+0000', form_name: 'AC Service Dec', ad_name: 'Reel 1', campaign_name: 'Trivandrum AC',
  fields: { full_name: 'Faseela', phone_number: '+919847012345', city: 'Kowdiar', email: 'f@example.com' }, ...extra,
});
const ingest = async (db, l) => { await asSuper(db); return (await rows(db, `select ingest_meta_lead($1::jsonb) as r`, [JSON.stringify(l)]))[0].r; };

test('a Meta lead is saved with its exact Meta time, form and ad, and linked to a customer', async () => {
  const s = await setup();
  const r = await ingest(s.db, lead('m1'));
  assert.equal(r.duplicate, false);
  const l = (await rows(s.db, 'select * from leads'))[0];
  assert.equal(l.name, 'Faseela');
  assert.equal(l.phone, '9847012345');
  assert.equal(l.area, 'Kowdiar');
  assert.equal(new Date(l.received_at).toISOString(), '2026-12-23T09:51:00.000Z');
  assert.equal(l.source, 'Meta · AC Service Dec');
  assert.equal(l.meta_ad, 'Reel 1');
  const c = (await rows(s.db, 'select email, area from customers'))[0];
  assert.equal(c.email, 'f@example.com');
});

test('leads rotate between active telecallers, skipping disabled ones', async () => {
  const s = await setup();
  const got = [];
  for (let i = 0; i < 4; i++) {
    const r = await ingest(s.db, lead(`m${i}`, { fields: { full_name: `P${i}`, phone_number: `98470000${10 + i}` } }));
    got.push(r.telecaller_id);
  }
  assert.deepEqual(got, [s.t1, s.t2, s.t1, s.t2]);
});

test('the same Meta lead sent twice is saved once', async () => {
  const s = await setup();
  await ingest(s.db, lead('m1'));
  const again = await ingest(s.db, lead('m1'));
  assert.equal(again.duplicate, true);
  assert.equal((await rows(s.db, 'select id from leads')).length, 1);
});

test('someone who fills the form again while their lead is still open is not duplicated; a note is added', async () => {
  const s = await setup();
  await ingest(s.db, lead('m1'));
  const r = await ingest(s.db, lead('m2', { created_time: '2026-12-24T05:00:00+0000' }));
  assert.equal(r.duplicate, true);
  const ls = await rows(s.db, 'select notes, received_at from leads');
  assert.equal(ls.length, 1);
  assert.match(ls[0].notes, /Filled the Meta form again/);
});

test('custom form questions are kept in the notes', async () => {
  const s = await setup();
  await ingest(s.db, lead('m1', { fields: { full_name: 'Anil', phone_number: '9847012399', 'how_many_ac_units?': '2', 'preferred_time': 'Evening' } }));
  const l = (await rows(s.db, 'select notes from leads'))[0];
  assert.match(l.notes, /How many ac units\?: 2/);
  assert.match(l.notes, /Preferred time: Evening/);
});

test('with no active telecaller the lead waits unassigned for the admin', async () => {
  const s = await setup();
  await asSuper(s.db);
  await s.db.query(`update profiles set active=false where role='telecaller'`);
  const r = await ingest(s.db, lead('m1'));
  assert.equal(r.telecaller_id, null);
});

test('only the server can add Meta leads; signed-in users cannot', async () => {
  const s = await setup();
  for (const u of [s.admin, s.t1]) {
    await as(s.db, u);
    await assert.rejects(s.db.query(`select ingest_meta_lead($1::jsonb)`, [JSON.stringify(lead('x'))]));
  }
});

test('telecaller sees only their own Meta leads; admin and Leads managers see all', async () => {
  const s = await setup();
  await ingest(s.db, lead('m1'));
  await ingest(s.db, lead('m2', { fields: { full_name: 'B', phone_number: '9847012300' } }));
  await as(s.db, s.t1);
  assert.equal((await rows(s.db, 'select id from leads')).length, 1);
  await as(s.db, s.mgr);
  assert.equal((await rows(s.db, 'select id from leads')).length, 2);
  await as(s.db, s.admin);
  assert.equal((await rows(s.db, 'select id from leads')).length, 2);
});

test('phones register for notifications; a phone moving to another login follows the new user', async () => {
  const s = await setup();
  await as(s.db, s.t1);
  await s.db.query(`select register_push_token('fcm-token-0001-abc', 'android')`);
  await as(s.db, s.t2);
  await s.db.query(`select register_push_token('fcm-token-0001-abc', 'android')`);
  await asSuper(s.db);
  assert.equal((await rows(s.db, `select user_id from push_tokens where token='fcm-token-0001-abc'`))[0].user_id, s.t2);
  await as(s.db, s.t1);
  assert.equal((await rows(s.db, 'select token from push_tokens')).length, 0);
});
