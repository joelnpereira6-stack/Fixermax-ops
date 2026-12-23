// Supabase Edge Function: brings leads from Meta (Facebook / Instagram) lead ads into Fixermax.
//  GET  ?hub.mode=subscribe…      Meta checks the webhook (answers with hub.challenge)
//  POST (from Meta, signed)       a new lead was submitted: fetch it, save it, notify the telecaller
//  POST {op:'sync'}  x-cron-token every 10 minutes: re-check the last 2 days so nothing is ever missed
//  POST {op:'status'|'save'|'connect'|'sync_now'|'test_push'}  main admin only (signed-in token)
import { createClient } from 'npm:@supabase/supabase-js@2';
import { notify } from './push.ts';

const GRAPH = 'https://graph.facebook.com/v21.0';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

const KEYS = ['meta_app_id', 'meta_app_secret', 'meta_page_id', 'meta_token', 'meta_verify_token', 'firebase_sa', 'cron_token', 'meta_last_ok', 'meta_last_error'] as const;
type Key = (typeof KEYS)[number];
async function settings(): Promise<Partial<Record<Key, string>>> {
  const { data } = await db.from('app_secrets').select('name, value');
  return Object.fromEntries((data ?? []).map((r) => [r.name, r.value]));
}
const setSetting = (name: Key, value: string) => db.from('app_secrets').upsert({ name, value, updated_at: new Date().toISOString() });

function same(a: string, b: string) {
  if (!a || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function hmacHex(secret: string, body: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function graph(path: string, token: string, init?: RequestInit) {
  const sep = path.includes('?') ? '&' : '?';
  const r = await fetch(`${GRAPH}/${path}${sep}access_token=${encodeURIComponent(token)}`, init);
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error?.message ?? `Meta error ${r.status}`);
  return j;
}

/** A page token can read leads. A system-user or user token is turned into the page's own token. */
async function pageToken(s: Partial<Record<Key, string>>): Promise<string> {
  if (!s.meta_token || !s.meta_page_id) throw new Error('Meta is not set up yet');
  try {
    const p = await graph(`${s.meta_page_id}?fields=access_token`, s.meta_token);
    if (p.access_token) return p.access_token;
  } catch { /* already a page token */ }
  return s.meta_token;
}

const formNames = new Map<string, string>();
async function saveLead(token: string, leadId: string, s: Partial<Record<Key, string>>) {
  const l = await graph(`${leadId}?fields=created_time,field_data,ad_name,campaign_name,form_id`, token);
  let form = l.form_id ? formNames.get(l.form_id) : undefined;
  if (l.form_id && !form) {
    form = await graph(`${l.form_id}?fields=name`, token).then((f) => f.name as string).catch(() => undefined);
    if (form) formNames.set(l.form_id, form);
  }
  const fields: Record<string, string> = {};
  for (const f of l.field_data ?? []) fields[f.name] = (f.values ?? []).join(', ');
  const { data, error } = await db.rpc('ingest_meta_lead', { p: {
    meta_lead_id: leadId, created_time: l.created_time, form_name: form ?? null, ad_name: l.ad_name ?? null, campaign_name: l.campaign_name ?? null, fields,
  } });
  if (error) throw new Error(error.message);
  const r = data as { id: string; telecaller_id: string | null; name: string; area: string | null; duplicate: boolean };
  if (!r.duplicate && r.telecaller_id) {
    await notify(db, s.firebase_sa ?? null, [r.telecaller_id], 'New lead', `${r.name}${r.area ? ` · ${r.area}` : ''}${form ? ` · ${form}` : ''}`, { lead_id: r.id, channel: 'leads' });
  }
  return r;
}

async function sync(days = 2) {
  const s = await settings();
  const token = await pageToken(s);
  const since = Math.floor(Date.now() / 1000) - days * 86400;
  const forms = await graph(`${s.meta_page_id}/leadgen_forms?fields=id,name&limit=100`, token);
  let added = 0;
  let seen = 0;
  for (const f of forms.data ?? []) {
    formNames.set(f.id, f.name);
    let url: string | null = `${f.id}/leads?fields=id&limit=100&filtering=${encodeURIComponent(JSON.stringify([{ field: 'time_created', operator: 'GREATER_THAN', value: since }]))}`;
    while (url) {
      const page = await graph(url, token);
      for (const l of page.data ?? []) {
        seen++;
        const r = await saveLead(token, l.id, s);
        if (!r.duplicate) added++;
      }
      const next: string | undefined = page.paging?.next;
      url = next ? next.replace(`${GRAPH}/`, '').replace(/&access_token=[^&]+/, '') : null;
    }
  }
  await setSetting('meta_last_ok', new Date().toISOString());
  return { forms: (forms.data ?? []).length, seen, added };
}

async function isMainAdmin(req: Request) {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return false;
  const { data } = await db.auth.getUser(token);
  if (!data?.user) return false;
  const { data: p } = await db.from('profiles').select('role, active').eq('id', data.user.id).single();
  return !!p && p.active && p.role === 'main_admin' ? data.user.id : false;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = new URL(req.url);

  // Meta checking the webhook address
  if (req.method === 'GET') {
    const s = await settings();
    if (url.searchParams.get('hub.mode') === 'subscribe' && s.meta_verify_token && same(url.searchParams.get('hub.verify_token') ?? '', s.meta_verify_token)) {
      return new Response(url.searchParams.get('hub.challenge') ?? '', { status: 200 });
    }
    return new Response('Forbidden', { status: 403 });
  }
  if (req.method !== 'POST') return reply(405, { error: 'Use POST' });

  const raw = await req.text();
  const signature = req.headers.get('x-hub-signature-256');

  // A lead from Meta
  if (signature) {
    const s = await settings();
    if (!s.meta_app_secret || !same(signature, `sha256=${await hmacHex(s.meta_app_secret, raw)}`)) return reply(401, { error: 'Bad signature' });
    try {
      const body = JSON.parse(raw);
      const token = await pageToken(s);
      for (const entry of body.entry ?? []) {
        for (const ch of entry.changes ?? []) {
          if (ch.field === 'leadgen' && ch.value?.leadgen_id) await saveLead(token, String(ch.value.leadgen_id), s);
        }
      }
      await setSetting('meta_last_ok', new Date().toISOString());
    } catch (e) {
      await setSetting('meta_last_error', `${new Date().toISOString()} ${(e as Error).message}`);
      // The 10-minute check will pick the lead up; tell Meta we got the message.
    }
    return reply(200, { ok: true });
  }

  let b: Record<string, unknown> = {};
  try { b = raw ? JSON.parse(raw) : {}; } catch { return reply(400, { error: 'Bad request' }); }

  // The 10-minute safety check, called by the database scheduler
  if (b.op === 'sync') {
    const s = await settings();
    if (!s.cron_token || !same(req.headers.get('x-cron-token') ?? '', s.cron_token)) return reply(401, { error: 'Not allowed' });
    if (!s.meta_token || !s.meta_page_id) return reply(200, { skipped: 'Meta not set up' });
    try { return reply(200, await sync(2)); } catch (e) {
      await setSetting('meta_last_error', `${new Date().toISOString()} ${(e as Error).message}`);
      return reply(200, { error: (e as Error).message });
    }
  }

  // Settings screen (main admin only)
  const adminId = await isMainAdmin(req);
  if (!adminId) return reply(403, { error: 'Only the main admin can do this' });
  const s = await settings();
  try {
    if (b.op === 'status') {
      return reply(200, {
        meta: { app_id: s.meta_app_id ?? '', page_id: s.meta_page_id ?? '', has_secret: !!s.meta_app_secret, has_token: !!s.meta_token,
          last_ok: s.meta_last_ok ?? null, last_error: s.meta_last_error ?? null },
        firebase: { has_key: !!s.firebase_sa, project: s.firebase_sa ? JSON.parse(s.firebase_sa).project_id : null },
        webhook_url: `${Deno.env.get('SUPABASE_URL')}/functions/v1/meta-leads`, verify_token: s.meta_verify_token ?? null,
      });
    }
    if (b.op === 'save') {
      const allowed: Key[] = ['meta_app_id', 'meta_app_secret', 'meta_page_id', 'meta_token', 'firebase_sa'];
      for (const k of allowed) {
        const v = typeof b[k] === 'string' ? (b[k] as string).trim() : '';
        if (!v) continue;
        if (k === 'firebase_sa') {
          const j = JSON.parse(v);
          if (!j.project_id || !j.client_email || !j.private_key) return reply(400, { error: 'That is not a Firebase service account key file' });
        }
        await setSetting(k, v);
      }
      if (!s.meta_verify_token) await setSetting('meta_verify_token', crypto.randomUUID().replaceAll('-', ''));
      await db.from('activity_log').insert({ actor_id: adminId, action: 'settings_saved', table_name: 'app_secrets', after: { changed: allowed.filter((k) => b[k]) } });
      return reply(200, { ok: true });
    }
    if (b.op === 'connect') {
      if (!s.meta_app_id || !s.meta_app_secret || !s.meta_page_id || !s.meta_token) return reply(400, { error: 'Fill in App ID, App secret, Page ID and Access token first' });
      let verify = s.meta_verify_token;
      if (!verify) { verify = crypto.randomUUID().replaceAll('-', ''); await setSetting('meta_verify_token', verify); }
      const callback = `${Deno.env.get('SUPABASE_URL')}/functions/v1/meta-leads`;
      // 1) tell Meta where to send new leads (app-level webhook)
      await graph(`${s.meta_app_id}/subscriptions`, `${s.meta_app_id}|${s.meta_app_secret}`, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ object: 'page', callback_url: callback, fields: 'leadgen', verify_token: verify, include_values: 'true' }),
      });
      // 2) subscribe this page to the app for lead events
      const token = await pageToken(s);
      await graph(`${s.meta_page_id}/subscribed_apps`, token, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ subscribed_fields: 'leadgen' }),
      });
      const page = await graph(`${s.meta_page_id}?fields=name`, token);
      await setSetting('meta_last_error', '');
      return reply(200, { ok: true, page: page.name });
    }
    if (b.op === 'sync_now') return reply(200, await sync(Number(b.days) > 0 ? Math.min(Number(b.days), 90) : 2));
    if (b.op === 'test_push') {
      const n = await notify(db, s.firebase_sa ?? null, [adminId], 'Fixermax test', 'Notifications are working on this phone.', { channel: 'leads' });
      return reply(200, { sent: n });
    }
  } catch (e) {
    return reply(400, { error: (e as Error).message });
  }
  return reply(400, { error: 'Unknown op' });
});
