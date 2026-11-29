// Shared browser Supabase client for customer accounts.
// Config (URL + public key) is embedded by Base.astro as JSON in #sb-config; `sb` is null when it isn't set.
// "Remember me" (localStorage flag) decides whether the session lives in localStorage or sessionStorage.
import { createClient } from '@supabase/supabase-js';

let cfg = {};
try { cfg = JSON.parse(document.getElementById('sb-config')?.textContent || '{}'); } catch { cfg = {}; }

export const REMEMBER = 'zephyr-remember';
const storage = {
  getItem: (k) => localStorage.getItem(k) ?? sessionStorage.getItem(k),
  setItem: (k, v) => {
    const keep = localStorage.getItem(REMEMBER) !== '0';
    (keep ? localStorage : sessionStorage).setItem(k, v);
    (keep ? sessionStorage : localStorage).removeItem(k);
  },
  removeItem: (k) => { localStorage.removeItem(k); sessionStorage.removeItem(k); },
};

export const sb = cfg.url && cfg.key
  ? createClient(cfg.url, cfg.key, { auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } })
  : null;

/** Call one of our Supabase Edge Functions as the signed-in customer. Returns the raw Response. */
export async function callFunction(name, { method = 'POST', body, query } = {}) {
  const { data } = await sb.auth.getSession();
  const url = new URL(`${cfg.url}/functions/v1/${name}`);
  if (query) Object.entries(query).forEach(([k, v]) => url.searchParams.set(k, v));
  return fetch(url, {
    method,
    headers: { apikey: cfg.key, Authorization: `Bearer ${data.session?.access_token ?? ''}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
}

/** JSON function call: resolves with the parsed body, throws Error(message) on failure. */
export async function callJson(name, body) {
  const res = await callFunction(name, { body });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error || `Request failed (${res.status})`);
  return out;
}

/** Start PayFast checkout for an order: posts the signed form the server returns. */
export async function payOrder(orderId) {
  const { url, fields } = await callJson('payfast-checkout', { order_id: orderId });
  const f = document.createElement('form');
  f.method = 'POST'; f.action = url; f.style.display = 'none';
  for (const [k, v] of fields) { const i = document.createElement('input'); i.type = 'hidden'; i.name = k; i.value = v; f.append(i); }
  document.body.append(f);
  f.submit();
}

export const loginUrl = (next = location.pathname + location.search) => `/login/?next=${encodeURIComponent(next)}`;

/**
 * For pages that need an account. Resolves with the signed-in user, or sends the visitor to /login/ (which
 * brings them back here afterwards) and never resolves. Resolves null when accounts aren't configured.
 */
export async function requireUser() {
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  if (data.session?.user) return data.session.user;
  location.replace(loginUrl());
  return new Promise(() => {});
}

export const displayName = (user) =>
  user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email?.split('@')[0] || 'there';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
