// Shared helpers for Zephyr Edge Functions: env, CORS, Supabase clients, JSON responses, money/date formatting.
import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2';

export const env = (k: string, fallback = ''): string => Deno.env.get(k) ?? fallback;

export const SITE_URL = env('SITE_URL', 'https://zephyrconsulting.co.za').replace(/\/$/, '');
export const STAFF_EMAIL = env('STAFF_EMAIL', 'info@zephyrconsulting.co.za');

export const company = {
  name: env('COMPANY_NAME', 'Zephyr Consulting (Pty) Ltd'),
  address: env('COMPANY_ADDRESS', '103 Park Mansions, Van der Merwe Street, Hillbrow, Gauteng, 2001'),
  regNo: env('COMPANY_REG_NO', '2026/772679/07'),
  vatNo: env('COMPANY_VAT_NO'),           // set this once VAT-registered: documents become "Tax invoice" with 15% VAT
  email: env('COMPANY_EMAIL', 'info@zephyrconsulting.co.za'),
  website: env('COMPANY_WEBSITE', 'zephyrconsulting.co.za'),
};

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

export const fail = (message: string, status = 400) => json({ error: message }, status);

/** Service-role client: bypasses RLS. Only use after checking who is asking. */
export const admin = (): SupabaseClient =>
  createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });

/**
 * A secret from the function environment, or else from Vault (public.app_secret, service role only).
 * Vault lets secrets be stored from the SQL Editor: select vault.create_secret('<value>', '<vault name>');
 */
const secretCache = new Map<string, string>();
export async function secret(envName: string, vaultName: string): Promise<string> {
  const fromEnv = env(envName);
  if (fromEnv) return fromEnv;
  if (secretCache.has(vaultName)) return secretCache.get(vaultName)!;
  const { data, error } = await admin().rpc('app_secret', { p_name: vaultName });
  if (error) { console.error(`[secret] ${vaultName}: ${error.message}`); return ''; }
  const value = typeof data === 'string' ? data : '';
  if (value) secretCache.set(vaultName, value);
  return value;
}

/** Client acting as the signed-in customer (RLS applies), plus their user record. Null when not signed in. */
export async function asUser(req: Request): Promise<{ db: SupabaseClient; user: User } | null> {
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return null;
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await db.auth.getUser(auth.slice(7));
  if (error || !data.user) return null;
  return { db, user: data.user };
}

export const displayName = (u: { email?: string | null; user_metadata?: Record<string, unknown> } | null) =>
  String(u?.user_metadata?.full_name || u?.user_metadata?.name || u?.email?.split('@')[0] || 'Customer');

export const rand = (n: number | string) =>
  'R ' + Number(n).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\u00A0/g, ' ');

export const day = (iso: string | Date) =>
  new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Johannesburg' });

/** Add one billing period to a date. */
export function addPeriod(from: Date, billing: 'month' | 'year'): Date {
  const d = new Date(from);
  if (billing === 'year') d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d;
}
