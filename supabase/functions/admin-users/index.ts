// Supabase Edge Function: create logins, reset passwords, disable/enable and change access.
// Runs on the server with the service key; the app never holds that key.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { authorize, toEmail, validateRequest, type Role } from './logic.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { ok: false, error: 'Use POST' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return reply(401, { ok: false, error: 'Please sign in again' });

  // Verify the caller's session token with the server-side client (no anon key needed).
  const admin = createClient(url, service, { auth: { persistSession: false } });
  const { data: who } = await admin.auth.getUser(token);
  if (!who?.user) return reply(401, { ok: false, error: 'Please sign in again' });
  const { data: caller } = await admin.from('profiles').select('id, role, sections, active').eq('id', who.user.id).single();
  if (!caller || !caller.active) return reply(403, { ok: false, error: 'Your account is disabled' });

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return reply(400, { ok: false, error: 'Bad request' }); }
  const v = validateRequest(body);
  if (!v.ok) return reply(400, v);
  const op = body.op as 'create' | 'reset_password' | 'set_active' | 'update';

  let targetRole: Role;
  if (op === 'create') {
    targetRole = body.role as Role;
  } else {
    const { data: t } = await admin.from('profiles').select('role').eq('id', body.user_id).single();
    if (!t) return reply(404, { ok: false, error: 'User not found' });
    targetRole = t.role as Role;
  }
  if (!authorize(caller, op, targetRole)) return reply(403, { ok: false, error: 'You are not allowed to do this' });
  if (op === 'set_active' && body.user_id === caller.id && body.active === false) {
    return reply(400, { ok: false, error: "You can't disable your own login" });
  }
  if (op === 'update' && body.user_id === caller.id && body.role && body.role !== 'main_admin') {
    return reply(400, { ok: false, error: "You can't remove your own main admin role" });
  }

  const log = (rowId: string, after: unknown) =>
    admin.from('activity_log').insert({ actor_id: caller.id, action: `admin_${op}`, table_name: 'profiles', row_id: rowId, after });

  if (op === 'create') {
    const username = String(body.username);
    const { data: created, error } = await admin.auth.admin.createUser({
      email: toEmail(username), password: String(body.password), email_confirm: true, user_metadata: { username },
    });
    if (error || !created.user) {
      const taken = /already|exists|registered/i.test(error?.message ?? '');
      return reply(400, { ok: false, error: taken ? 'That username is taken' : 'Could not create the login' });
    }
    const profile = {
      id: created.user.id, username, full_name: String(body.full_name).trim(), phone: body.phone ?? null,
      role: targetRole, sections: targetRole === 'manager' ? (body.sections ?? []) : [], must_change_password: true,
    };
    const { error: pErr } = await admin.from('profiles').insert(profile);
    if (pErr) {
      await admin.auth.admin.deleteUser(created.user.id);
      return reply(400, { ok: false, error: 'Could not save the profile' });
    }
    await log(created.user.id, { username, role: targetRole, sections: profile.sections });
    return reply(200, { ok: true, user_id: created.user.id });
  }

  const userId = String(body.user_id);
  if (op === 'reset_password') {
    const { error } = await admin.auth.admin.updateUserById(userId, { password: String(body.password) });
    if (error) return reply(400, { ok: false, error: 'Could not reset the password' });
    await admin.from('profiles').update({ must_change_password: true }).eq('id', userId);
    await log(userId, { password_reset: true });
    return reply(200, { ok: true });
  }
  if (op === 'set_active') {
    const active = body.active === true;
    await admin.auth.admin.updateUserById(userId, { ban_duration: active ? 'none' : '876000h' });
    await admin.from('profiles').update({ active }).eq('id', userId);
    await log(userId, { active });
    return reply(200, { ok: true });
  }
  // update
  const patch: Record<string, unknown> = {};
  for (const k of ['full_name', 'phone', 'role', 'sections'] as const) if (body[k] !== undefined) patch[k] = body[k];
  if (patch.role && patch.role !== 'manager') patch.sections = [];
  const { error } = await admin.from('profiles').update(patch).eq('id', userId);
  if (error) return reply(400, { ok: false, error: 'Could not update the user' });
  await log(userId, patch);
  return reply(200, { ok: true });
});
