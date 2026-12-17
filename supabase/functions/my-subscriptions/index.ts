// POST (signed-in customer): all my Zephyr subscriptions, for My account → Subscriptions. Read only.
//
// Every app bills inside the app and keeps its own subscriptions, so this asks each app's server (shared
// secret, server to server) about the customer's own VERIFIED email address. The address always comes from the
// session, never from the request. Nothing is stored here. An app that isn't set up or doesn't answer is
// reported as such, so the page never claims "no subscription" when we simply don't know.
import { asUser, cors, fail, json, secret } from '../_shared/common.ts';
import { fromWebsiteRow, LOOKUP_APPS, normalise, type Subscription } from '../_shared/subscriptions.ts';

type AppResult = { app: string; state: 'ok' | 'unavailable' | 'not_connected'; subscriptions: Subscription[] };

async function askApp(app: string, email: string): Promise<AppResult> {
  const name = app.toUpperCase();
  const [url, key] = await Promise.all([
    secret(`LOOKUP_URL_${name}`, `lookup_url_${app}`), secret(`LOOKUP_SECRET_${name}`, `lookup_secret_${app}`),
  ]);
  if (!url.startsWith('https://') || !key) return { app, state: 'not_connected', subscriptions: [] };
  try {
    const res = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { app, state: 'ok', subscriptions: normalise(app, await res.json()) };
  } catch (e) {
    console.error(`[my-subscriptions] ${app}: ${e instanceof Error ? e.message : e}`);
    return { app, state: 'unavailable', subscriptions: [] };
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('POST only', 405);
  const me = await asUser(req);
  if (!me) return fail('Please sign in first.', 401);
  if (!me.user.email || !me.user.email_confirmed_at) return fail('Please confirm your email address first.', 403);

  const [apps, own] = await Promise.all([
    Promise.all(LOOKUP_APPS.map((app) => askApp(app, me.user.email!))),
    me.db.from('subscriptions') // row level security: the customer's own rows only
      .select('ref,item_slug,item_name,plan,status,current_period_end,cancel_at_period_end,amount,billing')
      .order('created_at', { ascending: false }),
  ]);
  if (own.error) console.error(`[my-subscriptions] website: ${own.error.message}`);
  return json({
    email: me.user.email,
    apps,
    website: { app: 'website', state: own.error ? 'unavailable' : 'ok', subscriptions: (own.data ?? []).map(fromWebsiteRow) },
  });
});
