// Sends phone notifications through Firebase Cloud Messaging (HTTP v1) with the Firebase service account.
import { importPKCS8, SignJWT } from 'npm:jose@5';
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2';

type ServiceAccount = { project_id: string; client_email: string; private_key: string };
let cached: { token: string; exp: number } | null = null;

async function accessToken(sa: ServiceAccount): Promise<string> {
  if (cached && cached.exp > Date.now() + 60_000) return cached.token;
  const key = await importPKCS8(sa.private_key, 'RS256');
  const jwt = await new SignJWT({ scope: 'https://www.googleapis.com/auth/firebase.messaging' })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(sa.client_email).setSubject(sa.client_email).setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt().setExpirationTime('1h').sign(key);
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  });
  if (!r.ok) throw new Error(`Firebase sign-in failed (${r.status})`);
  const j = await r.json();
  cached = { token: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return cached.token;
}

/** Notifies every phone of these users. Returns how many phones got it. Never throws. */
export async function notify(db: SupabaseClient, saJson: string | null, userIds: string[], title: string, body: string, data: Record<string, string>): Promise<number> {
  if (!saJson || !userIds.length) return 0;
  try {
    const sa = JSON.parse(saJson) as ServiceAccount;
    const { data: rows } = await db.from('push_tokens').select('token').in('user_id', userIds);
    if (!rows?.length) return 0;
    const token = await accessToken(sa);
    let sent = 0;
    for (const { token: to } of rows) {
      const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
        method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: { token: to, notification: { title, body }, data,
          android: { priority: 'high', notification: { channel_id: data.channel ?? 'leads', sound: 'default' } } } }),
      });
      if (r.ok) sent++;
      else if (r.status === 404 || r.status === 400) await db.from('push_tokens').delete().eq('token', to); // phone uninstalled or token stale
    }
    return sent;
  } catch (e) {
    console.error('push failed', e);
    return 0;
  }
}
