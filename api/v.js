// Website analytics collector (Vercel Function). Receives one beacon per page view from src/scripts/analytics.js
// and records it through the analytics_ingest() database function. Cookieless; the IP address is used only to
// make today's salted visitor hash and is never stored. See supabase/migrations/20261217000000_website_analytics.sql.
//
// Environment (Vercel → Settings → Environment Variables, Production only):
//   SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY (or SUPABASE_ANON_KEY): already used by the site
//   ANALYTICS_INGEST_KEY: same value as the 'analytics_ingest_key' vault secret
import { buildHit, MAX_BODY } from './_analytics.js';

// Always 204: the browser does nothing with the answer, and a uniform reply tells probers nothing.
const done = () => new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });

export default {
  async fetch(request) {
    if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });

    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_ANON_KEY;
    const ingestKey = process.env.ANALYTICS_INGEST_KEY;
    if (!url || !key || !ingestKey) return done(); // not configured (e.g. preview deployments): collect nothing

    let body;
    try {
      const raw = await request.text();
      if (raw.length > MAX_BODY) return done();
      body = JSON.parse(raw);
    } catch { return done(); }

    const { hit } = buildHit(body, request.headers);
    if (!hit) return done();

    try {
      const res = await fetch(`${url}/rest/v1/rpc/analytics_ingest`, {
        method: 'POST',
        headers: { apikey: key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_key: ingestKey, p: hit }),
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) console.error('[analytics] ingest failed', res.status, (await res.text()).slice(0, 200));
      else {
        const out = await res.json().catch(() => null);
        if (out === 'denied') console.error('[analytics] ingest key rejected: check ANALYTICS_INGEST_KEY and the vault secret');
      }
    } catch (e) {
      console.error('[analytics]', e instanceof Error ? e.message : e);
    }
    return done();
  },
};
