// npm run test:analytics. Unit tests for the analytics collector (api/v.js and api/_analytics.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildHit, cleanPath, cleanReferrer, sourceGroup, deviceClass, isBot } from '../api/_analytics.js';
import collector from '../api/v.js';

const PHONE = 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const DESKTOP = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';
const hdrs = (extra = {}) => new Headers({
  host: 'zephyrconsulting.co.za', 'user-agent': PHONE, 'x-forwarded-for': '41.13.2.9, 10.0.0.1',
  'x-vercel-ip-country': 'ZA', 'x-vercel-ip-country-region': 'GP', 'x-vercel-ip-city': 'Johannesburg', ...extra,
});

test('a phone visit from Gauteng becomes South Africa → Gauteng', () => {
  const { hit } = buildHit({ p: '/products/safespace/', r: 'https://www.linkedin.com/feed/', w: 412 }, hdrs());
  assert.equal(hit.kind, 'pageview');
  assert.equal(hit.country, 'ZA');
  assert.equal(hit.region, 'GP');
  assert.equal(hit.city, 'Johannesburg');
  assert.equal(hit.device_class, 'mobile');
  assert.equal(hit.os_family, 'Android');
  assert.equal(hit.browser_family, 'Chrome');
  assert.equal(hit.source_group, 'social');
  assert.equal(hit.referrer_host, 'linkedin.com');
  assert.equal(hit.ip, '41.13.2.9'); // used for the hash in the database, never stored
});

test('a visit through a German VPN exit is recorded as Germany', () => {
  const { hit } = buildHit({ p: '/' }, hdrs({ 'x-vercel-ip-country': 'DE', 'x-vercel-ip-country-region': 'HE', 'x-vercel-ip-city': 'Frankfurt%20am%20Main' }));
  assert.deepEqual([hit.country, hit.region, hit.city], ['DE', 'HE', 'Frankfurt am Main']);
});

test('bots, crawlers, AI agents and command-line tools are not counted', () => {
  for (const ua of ['curl/8.4.0', 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)',
    'Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)', 'Mozilla/5.0 HeadlessChrome/120.0', '']) {
    assert.equal(buildHit({ p: '/' }, hdrs({ 'user-agent': ua })).skip, 'bot', ua);
  }
  assert.equal(isBot(DESKTOP), false);
});

test('Global Privacy Control and Do Not Track are respected', () => {
  assert.equal(buildHit({ p: '/' }, hdrs({ 'sec-gpc': '1' })).skip, 'opt-out');
  assert.equal(buildHit({ p: '/' }, hdrs({ dnt: '1' })).skip, 'opt-out');
});

test('only the live site is counted, not previews or other hosts', () => {
  assert.equal(buildHit({ p: '/' }, hdrs({ host: 'zephyr-3d-git-x.vercel.app' })).skip, 'host');
  assert.equal(buildHit({ p: '/' }, hdrs({ host: 'localhost:4321' })).skip, 'host');
  assert.ok(buildHit({ p: '/' }, hdrs({ host: 'www.zephyrconsulting.co.za' })).hit);
});

test('query strings and fragments never reach the database (they can hold emails or tokens)', () => {
  assert.equal(cleanPath('/login/?email=a@b.co#token'), '/login/');
  assert.equal(cleanPath('javascript:alert(1)'), null);
  assert.equal(cleanPath('/<script>'), null);
  assert.deepEqual(cleanReferrer('https://mail.google.com/mail/u/0/?q=secret'), { host: 'mail.google.com', path: '/mail/u/0/' });
  assert.deepEqual(cleanReferrer('https://zephyrconsulting.co.za/about/'), { host: null, path: null }); // internal
  assert.deepEqual(cleanReferrer('not a url'), { host: null, path: null });
});

test('traffic sources are grouped', () => {
  assert.equal(sourceGroup(null, {}), 'direct');
  assert.equal(sourceGroup('google.co.za', {}), 'search');
  assert.equal(sourceGroup('tiktok.com', {}), 'social');
  assert.equal(sourceGroup('t.co', {}), 'social');
  assert.equal(sourceGroup('mail.google.com', {}), 'email');
  assert.equal(sourceGroup('example.org', {}), 'referral');
  assert.equal(sourceGroup('linkedin.com', { utm_campaign: 'dec-launch' }), 'campaign');
});

test('device class falls back to screen width when the browser does not say', () => {
  assert.equal(deviceClass(1440, DESKTOP), 'desktop');
  assert.equal(deviceClass(800, 'Mozilla/5.0 (X11; Linux x86_64)'), 'tablet');
  assert.equal(deviceClass(390, 'Mozilla/5.0 (X11; Linux x86_64)'), 'mobile');
});

test('goal events: only known names are accepted', () => {
  assert.equal(buildHit({ e: 'contact_submit', p: '/contact/' }, hdrs()).hit.name, 'contact_submit');
  assert.equal(buildHit({ e: 'app_download', p: '/products/safespace/' }, hdrs()).hit.kind, 'event');
  assert.equal(buildHit({ e: 'drop_tables', p: '/' }, hdrs()).skip, 'event');
});

// ---- the Vercel Function itself, with the database call stubbed ----
const env = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'pk', ANALYTICS_INGEST_KEY: 'k'.repeat(40) };
async function run(body, headers = hdrs(), method = 'POST') {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return new Response('"ok"', { status: 200 }); };
  Object.assign(process.env, env);
  try {
    const req = new Request('https://zephyrconsulting.co.za/api/v', { method, headers, body: method === 'POST' ? body : undefined });
    return { res: await collector.fetch(req), calls };
  } finally { globalThis.fetch = realFetch; }
}

test('collector: forwards a page view to analytics_ingest with the ingest key and public key only', async () => {
  const { res, calls } = await run(JSON.stringify({ p: '/services/', w: 1280 }));
  assert.equal(res.status, 204);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://example.supabase.co/rest/v1/rpc/analytics_ingest');
  assert.equal(calls[0].init.headers.apikey, 'pk');
  const sent = JSON.parse(calls[0].init.body);
  assert.equal(sent.p_key, env.ANALYTICS_INGEST_KEY);
  assert.equal(sent.p.path, '/services/');
});

test('collector: oversized, malformed, bot and GET requests send nothing to the database', async () => {
  assert.equal((await run('x'.repeat(5000))).calls.length, 0);
  assert.equal((await run('{not json')).calls.length, 0);
  assert.equal((await run(JSON.stringify({ p: '/' }), hdrs({ 'user-agent': 'curl/8.0' }))).calls.length, 0);
  const get = await run(null, hdrs(), 'GET');
  assert.equal(get.res.status, 405);
  assert.equal(get.calls.length, 0);
});

test('collector: does nothing when not configured (preview deployments)', async () => {
  const saved = process.env.ANALYTICS_INGEST_KEY;
  delete env.ANALYTICS_INGEST_KEY; delete process.env.ANALYTICS_INGEST_KEY;
  try {
    const { res, calls } = await run(JSON.stringify({ p: '/' }));
    assert.equal(res.status, 204);
    assert.equal(calls.length, 0);
  } finally { env.ANALYTICS_INGEST_KEY = saved; }
});
