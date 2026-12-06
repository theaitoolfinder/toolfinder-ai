/**
 * My AI Tools Finder — private backend Worker  (Cloudflare)   name: admin-auth
 * ─────────────────────────────────────────────────────────────────────────────
 * Two jobs, both private:
 *
 *  1. ADMIN LOGIN — checks the 6-digit Google Authenticator code (TOTP, RFC 6238)
 *     and returns a short-lived signed session token (8 hours).
 *
 *  2. SUBSCRIBERS — the sign-up forms save emails HERE (Cloudflare KV storage),
 *     never in the public GitHub repo. The members gate asks this Worker
 *     "is this hash a subscriber?" and gets only yes/no. The full list can be
 *     read only with a valid admin session token (after the Authenticator code).
 *
 * ONE-TIME SETUP (Cloudflare dashboard):
 *   1. Storage & Databases → KV → Create namespace → name it:  subscribers
 *   2. Workers & Pages → admin-auth → Settings → Bindings → Add → KV namespace
 *        Variable name:  SUBS      Namespace:  subscribers      → Deploy
 *   3. Workers & Pages → admin-auth → Edit code → paste this whole file → Deploy.
 *   (TOTP_SECRET and SESSION_SECRET stay as they are.)
 *   4. For the weekly backup: Settings → Variables and Secrets → Add → type Secret,
 *        name BACKUP_KEY, value = the long random key kept on the owner's Mac.
 *        Without this secret the /backup route is switched off.
 *
 * Endpoints (all JSON; browsers must come from myaitoolsfinder.com):
 *   GET  /               health check
 *   POST /               { code }            → { ok, token, exp }       admin login
 *   POST /verify         { token }           → { ok }
 *   POST /subscribe      form or JSON: EMAIL [, FIRSTNAME]  → { success }  (public)
 *   POST /check          { hash } or { email } → { member }               (public, rate-limited)
 *   POST /admin/list     { token }           → { ok, count, subscribers[] }
 *   POST /admin/add      { token, email, name }
 *   POST /admin/delete   { token, hash }
 *   POST /survey         form: theme=<one of SURVEY_THEMES>  → { ok }   (public, rate-limited; counts only)
 *   GET  /survey/top     → { ok, total, themes:{theme:count} }            (public; counts only, no personal data)
 *   POST /backup         header "Authorization: Bearer <BACKUP_KEY>" → full list, read only
 */

// The 8 subscribers that existed before this Worker (already public as hashes only).
const SEED_HASHES = [
  "16c00bc41fc2baefd4d95fa5999cb5fa8144060b119655d348cf7011f2f35da8",
  "30a996a7b74835011b3f1e9bacccf9829937c1922b9929e29450c7dfdc0853d1",
  "410089ce05727103062d732f4920693d2d47e6cee0c96273c58e3317ecf99059",
  "4b7bc79417eb2e1396745289761d5e56e3af4b9bf62878cac5bfdd7d587a41b0",
  "8af9208b826d36829ca9ce2eb30b90c1d810cea7a44cbcb741267deaed23ba2a",
  "9878fd95470d9bfa9d29d174287b81d4cffeda1e91155aaa0442b7b61669e970",
  "ac1d4f040277511d972be10b07ac389349e6b0d22ca80ba5ec3df20eed22cf84",
  "af4f436106a77c765a88f7a4a952ecf5862e56afb90847ce77e616db35c3dc4a"
];

// "What should we write next?" The reader survey stores ONLY a count per fixed theme.
// No email, no IP, no free text: nothing a visitor types is ever kept or fed to anything.
const SURVEY_THEMES = ['writing', 'video', 'seo', 'automation', 'design', 'money', 'study', 'business'];

const ALLOWED_ORIGINS = ['https://myaitoolsfinder.com', 'https://www.myaitoolsfinder.com'];
const SESSION_HOURS   = 8;
const MAX_FAILS       = 5;                 // wrong codes allowed per IP …
const FAIL_WINDOW_MS  = 10 * 60 * 1000;    // … per 10 minutes

const fails = new Map();   // ip -> { n, t }   (per Worker instance; resets on redeploy)
let lastStepUsed = -1;     // a code can only be used once (blocks replay of a sniffed code)

// ── helpers ──────────────────────────────────────────────────────────────────
function cors(origin) {
  const ok = ALLOWED_ORIGINS.includes(origin);
  return {
    'Access-Control-Allow-Origin': ok ? origin : ALLOWED_ORIGINS[0],
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}
const json = (obj, status, headers) =>
  new Response(JSON.stringify(obj), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

function b32decode(s) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  s = String(s || '').replace(/=+$/, '').replace(/\s+/g, '').toUpperCase();
  let bits = '';
  for (const c of s) {
    const v = A.indexOf(c);
    if (v < 0) throw new Error('bad base32');
    bits += v.toString(2).padStart(5, '0');
  }
  const out = new Uint8Array(Math.floor(bits.length / 8));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  return out;
}

async function hotp(keyBytes, counter) {
  const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const buf = new ArrayBuffer(8);
  const dv = new DataView(buf);
  dv.setUint32(0, Math.floor(counter / 2 ** 32));
  dv.setUint32(4, counter >>> 0);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, buf));
  const off = h[19] & 0xf;
  const bin = ((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(bin % 1000000).padStart(6, '0');
}

// Returns the matching time-step (so we can block reuse) or -1. Allows ±1 step (30 s) of clock drift.
async function checkTotp(secretB32, code, nowMs = Date.now()) {
  if (!/^\d{6}$/.test(code)) return -1;
  const key = b32decode(secretB32);
  const step = Math.floor(nowMs / 30000);
  for (const d of [0, -1, 1]) {
    const expect = await hotp(key, step + d);
    let diff = 0;                                    // constant-time compare
    for (let i = 0; i < 6; i++) diff |= expect.charCodeAt(i) ^ code.charCodeAt(i);
    if (diff === 0) return step + d;
  }
  return -1;
}

const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64uStr = (s) => b64u(enc.encode(s));

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

async function makeToken(secret, expMs) {
  const payload = b64uStr(JSON.stringify({ exp: expMs }));
  return `${payload}.${await hmac(secret, payload)}`;
}

async function checkToken(secret, token) {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig) return false;
  const good = await hmac(secret, payload);
  let diff = good.length ^ sig.length;
  for (let i = 0; i < Math.min(good.length, sig.length); i++) diff |= good.charCodeAt(i) ^ sig.charCodeAt(i);
  if (diff !== 0) return false;
  try {
    const { exp } = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof exp === 'number' && exp > Date.now();
  } catch { return false; }
}

// ── subscribers ──────────────────────────────────────────────────────────────
const subHits = new Map();   // ip -> { n, t }  rate limits (per Worker instance)
function limited(key, max, windowMs) {
  const now = Date.now();
  let r = subHits.get(key);
  if (!r || now - r.t > windowMs) r = { n: 0, t: now };
  r.n++; subHits.set(key, r);
  if (subHits.size > 5000) subHits.clear();
  return r.n > max;
}
async function sha256hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', enc.encode(String(s).trim().toLowerCase()));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// First use: load the 8 earlier subscribers (hashes) into storage, once.
async function ensureSeed(env) {
  if (await env.SUBS.get('meta:seeded')) return;
  for (const h of SEED_HASHES) {
    await env.SUBS.put('s:' + h, '1', { metadata: { e: null, n: null, t: null, p: 'imported' } });
  }
  await env.SUBS.put('meta:seeded', '1');
}

async function addSubscriber(env, email, name, src) {
  const hash = await sha256hex(email);
  const key = 's:' + hash;
  if (!(await env.SUBS.get(key))) {
    await env.SUBS.put(key, '1', { metadata: { e: email, n: name || null, t: Date.now(), p: src || 'site' } });
  } else {
    // known hash (e.g. imported earlier): attach the email if we did not have it yet
    const { metadata } = await env.SUBS.getWithMetadata(key);
    if (metadata && !metadata.e) {
      await env.SUBS.put(key, '1', { metadata: { ...metadata, e: email, n: metadata.n || name || null } });
    }
  }
  return hash;
}

async function listSubscribers(env) {
  const out = []; let cursor;
  do {
    const page = await env.SUBS.list({ prefix: 's:', cursor });
    for (const k of page.keys) {
      const m = k.metadata || {};
      out.push({ hash: k.name.slice(2), email: m.e || null, name: m.n || null, ts: m.t || null, src: m.p || null });
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return out.sort((a, b) => (b.ts || 0) - (a.ts || 0));
}

// The backup key can only read the list. It cannot log in, add or delete.
async function backupKeyOk(env, request) {
  const given = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const [a, b] = await Promise.all([sha256hex(env.BACKUP_KEY), sha256hex(given)]);   // equal length, constant-time compare
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function readBody(request) {
  const ct = request.headers.get('Content-Type') || '';
  try {
    if (ct.includes('application/json')) return await request.json();
    if (ct.includes('multipart/form-data') || ct.includes('urlencoded')) {
      const fd = await request.formData();
      const o = {}; for (const [k, v] of fd.entries()) o[k] = typeof v === 'string' ? v : '';
      return o;
    }
  } catch { /* fall through */ }
  return {};
}

// ── main ─────────────────────────────────────────────────────────────────────
export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const h = cors(origin);
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    if (request.method === 'GET' && path === '/survey/top') {
      if (!env.SUBS) return json({ ok: false, error: 'storage not set up' }, 500, h);
      const counts = await Promise.all(SURVEY_THEMES.map(async t => parseInt(await env.SUBS.get('v:' + t)) || 0));
      const themes = Object.fromEntries(SURVEY_THEMES.map((t, i) => [t, counts[i]]));
      return json({ ok: true, total: counts.reduce((a, b) => a + b, 0), themes }, 200, { ...h, 'Cache-Control': 'public, max-age=300' });
    }
    if (request.method === 'GET') return json({ ok: true, service: 'admin-auth', subscribers: !!env.SUBS }, 200, h);
    if (request.method !== 'POST') return json({ ok: false }, 405, h);

    // ── read-only backup (called by the owner's Mac, not by a browser) ──────
    if (path === '/backup') {
      const secret = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
      if (!env.SUBS || String(env.BACKUP_KEY || '').length < 32) return json({ ok: false, error: 'backup not set up' }, 404, secret);
      const who = 'bak:' + (request.headers.get('CF-Connecting-IP') || 'unknown');
      if (!(await backupKeyOk(env, request))) {
        return limited(who, 10, 600e3) ? json({ ok: false, error: 'too many tries' }, 429, secret) : json({ ok: false, error: 'wrong key' }, 401, secret);
      }
      const subscribers = await listSubscribers(env);
      return json({ ok: true, count: subscribers.length, subscribers }, 200, secret);
    }

    if (!ALLOWED_ORIGINS.includes(origin)) return json({ ok: false, error: 'forbidden' }, 403, h);

    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const body = await readBody(request);
    const nostore = { ...h, 'Cache-Control': 'no-store' };

    // ── public: sign up ─────────────────────────────────────────────────────
    if (path === '/subscribe') {
      if (!env.SUBS) return json({ success: false, error: 'storage not set up' }, 500, h);
      if (body.email_address_check) return json({ success: true }, 200, h);        // honeypot: pretend OK
      const email = String(body.EMAIL || body.email || '').trim().toLowerCase();
      const name = String(body.FIRSTNAME || body.name || '').trim().slice(0, 60);
      if (email.length > 254 || !EMAIL_RE.test(email)) return json({ success: false, error: 'invalid email' }, 400, h);
      if (limited('sub:' + ip, 12, 3600e3)) return json({ success: false, error: 'too many tries' }, 429, h);
      await ensureSeed(env);
      await addSubscriber(env, email, name, String(body.src || 'site').slice(0, 30));
      return json({ success: true }, 200, nostore);
    }

    // ── public: reader survey vote (a count goes up by one, nothing else is kept) ──
    if (path === '/survey') {
      if (!env.SUBS) return json({ ok: false, error: 'storage not set up' }, 500, h);
      const theme = String(body.theme || '');
      if (!SURVEY_THEMES.includes(theme)) return json({ ok: false, error: 'unknown theme' }, 400, h);
      if (limited('vote:' + ip, 20, 3600e3)) return json({ ok: false, error: 'too many tries' }, 429, h);
      const n = parseInt(await env.SUBS.get('v:' + theme)) || 0;
      await env.SUBS.put('v:' + theme, String(n + 1));
      return json({ ok: true }, 200, nostore);
    }

    // ── public: is this person a subscriber? (answers yes/no only) ──────────
    if (path === '/check') {
      if (!env.SUBS) return json({ member: null, error: 'storage not set up' }, 500, h);
      if (limited('chk:' + ip, 40, 600e3)) return json({ member: null, error: 'too many tries' }, 429, h);
      let hash = String(body.hash || '').toLowerCase();
      if (!/^[0-9a-f]{64}$/.test(hash)) {
        const e = String(body.email || '').trim().toLowerCase();
        if (!EMAIL_RE.test(e)) return json({ member: false }, 200, nostore);
        hash = await sha256hex(e);
      }
      await ensureSeed(env);
      return json({ member: !!(await env.SUBS.get('s:' + hash)) }, 200, nostore);
    }

    // ── session check ───────────────────────────────────────────────────────
    if (path === '/verify') {
      if (!env.SESSION_SECRET) return json({ ok: false, error: 'not configured' }, 500, h);
      return json({ ok: await checkToken(env.SESSION_SECRET, body.token) }, 200, h);
    }

    // ── admin-only subscriber tools ─────────────────────────────────────────
    if (path.startsWith('/admin/')) {
      if (!env.SESSION_SECRET || !env.SUBS) return json({ ok: false, error: 'not configured' }, 500, h);
      if (!(await checkToken(env.SESSION_SECRET, body.token))) return json({ ok: false, error: 'login expired' }, 401, h);
      await ensureSeed(env);

      if (path === '/admin/list') {
        const out = await listSubscribers(env);
        return json({ ok: true, count: out.length, subscribers: out }, 200, nostore);
      }
      if (path === '/admin/add') {
        const email = String(body.email || '').trim().toLowerCase();
        if (email.length > 254 || !EMAIL_RE.test(email)) return json({ ok: false, error: 'invalid email' }, 400, h);
        await addSubscriber(env, email, String(body.name || '').trim().slice(0, 60), 'admin');
        return json({ ok: true }, 200, nostore);
      }
      if (path === '/admin/delete') {
        const hash = String(body.hash || '').toLowerCase();
        if (!/^[0-9a-f]{64}$/.test(hash)) return json({ ok: false, error: 'bad hash' }, 400, h);
        await env.SUBS.delete('s:' + hash);
        return json({ ok: true }, 200, nostore);
      }
      return json({ ok: false, error: 'unknown route' }, 404, h);
    }

    // ── admin login with an Authenticator code ──────────────────────────────
    if (!env.TOTP_SECRET || !env.SESSION_SECRET) return json({ ok: false, error: 'not configured' }, 500, h);
    const now = Date.now();
    let rec = fails.get(ip);
    if (rec && now - rec.t > FAIL_WINDOW_MS) { fails.delete(ip); rec = null; }
    if (rec && rec.n >= MAX_FAILS) {
      return json({ ok: false, error: 'too many tries — wait 10 minutes' }, 429, h);
    }

    const code = String(body.code || '').replace(/\s+/g, '');
    let step = -1;
    try { step = await checkTotp(env.TOTP_SECRET, code, now); } catch { return json({ ok: false, error: 'bad server key' }, 500, h); }

    if (step < 0 || step <= lastStepUsed) {
      fails.set(ip, { n: (rec ? rec.n : 0) + 1, t: rec ? rec.t : now });
      return json({ ok: false, error: 'wrong or already-used code' }, 401, h);
    }
    lastStepUsed = step;
    fails.delete(ip);
    const exp = now + SESSION_HOURS * 3600 * 1000;
    return json({ ok: true, token: await makeToken(env.SESSION_SECRET, exp), exp }, 200, h);
  },
};

// exported for tests
export { checkTotp, hotp, b32decode, makeToken, checkToken };
