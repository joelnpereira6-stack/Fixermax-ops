import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const root = new URL('../../', import.meta.url);

export async function freshDb() {
  const db = new PGlite();
  await db.exec(readFileSync(new URL('tests/db/auth_stub.sql', root), 'utf8'));
  const dir = new URL('supabase/migrations/', root);
  for (const f of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(new URL(f, dir), 'utf8'));
  }
  return db;
}

export async function asSuper(db) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
}

export async function as(db, userId) {
  await db.exec(`reset role;`);
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId]);
  await db.exec(`set role authenticated;`);
}

export async function addUser(db, { role, sections = [], active = true, username }) {
  await asSuper(db);
  const id = randomUUID();
  const u = username ?? `${role}.${id.slice(0, 6)}`;
  await db.query(`insert into auth.users(id, email) values ($1, $2)`, [id, `${u}@users.fixermax.app`]);
  await db.query(
    `insert into public.profiles(id, username, full_name, role, sections, active) values ($1,$2,$3,$4,$5,$6)`,
    [id, u, u, role, sections, active],
  );
  return id;
}

export async function addJob(db, fields) {
  await asSuper(db);
  const r = await db.query(
    `insert into public.jobs(customer_name, customer_phone, technician_id, photos_required_reached, photos_required_complete, status)
     values ($1,$2,$3,$4,$5,$6) returning id`,
    [fields.name ?? 'Omega', '9847012345', fields.tech ?? null, fields.photosReached ?? false, fields.photosComplete ?? false, fields.status ?? 'assigned'],
  );
  return r.rows[0].id;
}

export const rows = async (db, sql, params = []) => (await db.query(sql, params)).rows;
