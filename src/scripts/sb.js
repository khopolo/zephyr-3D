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

// Password-reset links carry their own session in the address (#access_token…&type=recovery), so they work in any
// browser, not only the one that asked for the reset. Take it out of the address bar before the client starts.
const onLogin = location.pathname.startsWith('/login');
const hash = new URLSearchParams(location.hash.slice(1)), query = new URLSearchParams(location.search);
export const recoveryLink = onLogin && hash.get('type') === 'recovery' && hash.get('access_token') && hash.get('refresh_token')
  ? { access_token: hash.get('access_token'), refresh_token: hash.get('refresh_token') } : null;
/** Error code from an email link that has expired or was already used. */
export const linkError = onLogin ? hash.get('error_code') || query.get('error_code') : null;
if (recoveryLink || linkError) history.replaceState(null, '', location.pathname);

// Change-of-email links land on /account/, often in a browser that isn't signed in. The first of the two links adds
// "message", the second adds "code", a dead link adds "error_code". Only our own fixed texts are ever shown.
const linkPart = (k) => hash.get(k) || query.get(k);
/** What to tell someone who has just followed a change-of-email link (a key of NOTICES), or null. */
export const emailNotice = !location.pathname.startsWith('/account') ? null
  : linkPart('error_code') ? 'email-expired' : linkPart('message') ? 'email-half' : linkPart('code') ? 'email-done' : null;
export const NOTICES = {
  'email-half': 'Link accepted. Now open the link we sent to your other email address to finish the change.',
  'email-done': 'Link accepted. Your email address has been changed, so please sign in with your new address.',
  'email-expired': 'That link has expired or was already used. If your email address hasn’t changed, sign in and request the change again.',
};
if (emailNotice && emailNotice !== 'email-done') history.replaceState(null, '', location.pathname + '#security');

export const sb = cfg.url && cfg.key
  ? createClient(cfg.url, cfg.key, { auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } })
  : null;

/** Email a password-reset link. Uses the implicit flow so the link also works in another browser or on another device. */
export const sendPasswordReset = (email) =>
  createClient(cfg.url, cfg.key, { auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'zephyr-reset' } })
    .auth.resetPasswordForEmail(email, { redirectTo: new URL('/login/', location.origin).href });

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

export const loginUrl = (next = location.pathname + location.search) => `/login/?next=${encodeURIComponent(next)}`;

/**
 * For pages that need an account. Resolves with the signed-in user, or sends the visitor to /login/ (which
 * brings them back here afterwards) and never resolves. Resolves null when accounts aren't configured.
 */
export async function requireUser() {
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  if (data.session?.user) return data.session.user;
  location.replace(emailNotice ? `${loginUrl('/account/#security')}&notice=${emailNotice}` : loginUrl());
  return new Promise(() => {});
}

export const displayName = (user) =>
  user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email?.split('@')[0] || 'there';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
