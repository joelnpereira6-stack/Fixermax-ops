// Supabase Edge Function: lets the GitHub build publish a new APK for the in-app update popup.
// No shared secret: each request carries GitHub's signed identity token (OIDC) for the build, and we
// accept it only if GitHub signed it for this repository's main branch.
//   POST {op:'start', version_code}            -> {path, signed_url}   (upload the APK to signed_url with PUT)
//   POST {op:'finish', version_code, version_name, size_bytes, notes} -> records the version, keeps the last 3 APKs
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createRemoteJWKSet, jwtVerify } from 'npm:jose@5';

const REPO_ID = '1505945383'; // joelnpereira6-stack/Fixermax-ops (the id stays the same if the repo is renamed)
const AUDIENCE = 'fixermax-publish';
const ISSUER = 'https://token.actions.githubusercontent.com';
const jwks = createRemoteJWKSet(new URL(`${ISSUER}/.well-known/jwks`));

const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const BUCKET = 'app';
const pathFor = (code: number) => `fixermax-ops-${code}.apk`;

async function fromOurBuild(req: Request): Promise<boolean> {
  const token = (req.headers.get('x-github-oidc') ?? '').trim();
  if (!token) return false;
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer: ISSUER, audience: AUDIENCE });
    return String(payload.repository_id) === REPO_ID && payload.ref === 'refs/heads/main' && payload.event_name !== 'pull_request';
  } catch {
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return reply(405, { error: 'Use POST' });
  if (!(await fromOurBuild(req))) return reply(401, { error: 'Not allowed' });
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return reply(400, { error: 'Bad request' }); }
  const code = Number(b.version_code);
  if (!Number.isInteger(code) || code < 1 || code > 2_000_000_000) return reply(400, { error: 'version_code must be a positive whole number' });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

  if (b.op === 'start') {
    const { data, error } = await admin.storage.from(BUCKET).createSignedUploadUrl(pathFor(code), { upsert: true });
    if (error || !data) return reply(500, { error: 'Could not prepare the upload' });
    return reply(200, { path: data.path, signed_url: data.signedUrl });
  }
  if (b.op === 'finish') {
    const name = String(b.version_name ?? '').slice(0, 40) || `1.0.${code}`;
    const { data: pub } = admin.storage.from(BUCKET).getPublicUrl(pathFor(code));
    const { error } = await admin.from('app_versions').upsert({
      version_code: code, version_name: name, apk_url: pub.publicUrl,
      size_bytes: Number(b.size_bytes) || null, notes: b.notes ? String(b.notes).slice(0, 500) : null,
    });
    if (error) return reply(500, { error: 'Could not record the version' });
    // keep the newest 3 APKs to stay inside the free storage
    const { data: files } = await admin.storage.from(BUCKET).list('', { limit: 100 });
    const old = (files ?? []).map((f) => f.name).filter((n) => /^fixermax-ops-\d+\.apk$/.test(n))
      .sort((x, y) => Number(y.match(/\d+/)![0]) - Number(x.match(/\d+/)![0])).slice(3);
    if (old.length) await admin.storage.from(BUCKET).remove(old);
    return reply(200, { ok: true, apk_url: pub.publicUrl });
  }
  return reply(400, { error: 'Unknown op' });
});
