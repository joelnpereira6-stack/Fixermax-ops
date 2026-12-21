// One-time setup: creates the main admin login and prints its password once.
// Usage: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node scripts/create-main-admin.mjs [username] [full name]
import { createClient } from '@supabase/supabase-js';
import { randomInt } from 'node:crypto';

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) { console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY'); process.exit(1); }
const username = process.argv[2] ?? 'fixermax.admin';
const fullName = process.argv[3] ?? 'Main Admin';

const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789#@%';
const password = Array.from({ length: 14 }, () => chars[randomInt(chars.length)]).join('');

const db = createClient(url, key, { auth: { persistSession: false } });
const { data: existing } = await db.from('profiles').select('id').eq('role', 'main_admin').limit(1);
if (existing?.length) { console.error('A main admin already exists. Reset its password from the app instead.'); process.exit(1); }

const { data, error } = await db.auth.admin.createUser({
  email: `${username}@users.fixermax.app`, password, email_confirm: true, user_metadata: { username },
});
if (error) { console.error('Could not create the login:', error.message); process.exit(1); }
const { error: pErr } = await db.from('profiles').insert({
  id: data.user.id, username, full_name: fullName, role: 'main_admin', must_change_password: true,
});
if (pErr) { await db.auth.admin.deleteUser(data.user.id); console.error('Could not save the profile:', pErr.message); process.exit(1); }
console.log(`Main admin created.\n  Username: ${username}\n  Temporary password: ${password}\nYou will be asked to set a new password at first sign-in.`);
