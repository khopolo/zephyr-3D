// PayFast helpers: signatures, URLs, ITN validation and the subscriptions API.
// Docs: https://developers.payfast.co.za/docs (custom integration, ITN, recurring billing, API).
import { createHash, timingSafeEqual } from 'node:crypto';
import { env } from './common.ts';

export const sandbox = () => env('PAYFAST_SANDBOX', 'true') !== 'false';
const host = () => (sandbox() ? 'https://sandbox.payfast.co.za' : 'https://www.payfast.co.za');
export const processUrl = () => `${host()}/eng/process`;
const validateUrl = () => `${host()}/eng/query/validate`;

export const merchant = () => ({
  id: env('PAYFAST_MERCHANT_ID', sandbox() ? '10000100' : ''),        // PayFast's public sandbox merchant
  key: env('PAYFAST_MERCHANT_KEY', sandbox() ? '46f0cd694581a' : ''),
  passphrase: env('PAYFAST_PASSPHRASE'),                     // PayFast's shared sandbox account has none
});

const md5 = (s: string) => createHash('md5').update(s).digest('hex');
/** Constant-time comparison, so response timing reveals nothing about the expected value. */
export const sameText = (a: string, b: string) => {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** PHP urlencode(), which PayFast's signatures are defined with: spaces become '+', hex is upper case. */
export const pfEncode = (v: string) =>
  encodeURIComponent(v).replace(/[!'()*~]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase()).replace(/%20/g, '+');

/** Checkout form signature: non-empty fields in the order sent, then the passphrase. */
export function checkoutSignature(fields: [string, string][], passphrase: string): string {
  const parts = fields.filter(([, v]) => v !== '').map(([k, v]) => `${k}=${pfEncode(v.trim())}`);
  if (passphrase) parts.push(`passphrase=${pfEncode(passphrase.trim())}`);
  return md5(parts.join('&'));
}

/** Field order PayFast expects for the signature (only the ones we use, in documented order). */
export const FIELD_ORDER = [
  'merchant_id', 'merchant_key', 'return_url', 'cancel_url', 'notify_url',
  'name_first', 'name_last', 'email_address', 'm_payment_id', 'amount', 'item_name', 'item_description',
  'custom_str1', 'custom_str2', 'subscription_type', 'billing_date', 'recurring_amount', 'frequency', 'cycles',
];

/**
 * Check an ITN (the server-to-server notification PayFast posts after a payment):
 * 1. the signature over all posted fields (except `signature`, in the order received) plus the passphrase;
 * 2. ask PayFast to confirm the same data (`/eng/query/validate` must answer VALID).
 * The caller must also check the amount against the order.
 */
export async function verifyItn(raw: string): Promise<{ ok: boolean; reason?: string; data: Record<string, string> }> {
  const params = new URLSearchParams(raw);
  const data: Record<string, string> = {};
  const parts: string[] = [];
  for (const [k, v] of params) {
    data[k] = v;
    if (k !== 'signature') parts.push(`${k}=${pfEncode(v.trim())}`);
  }
  const paramString = parts.join('&');
  const { passphrase } = merchant();
  // Live payments must be signed with our passphrase; without it anyone could compute a signature.
  if (!sandbox() && !passphrase) return { ok: false, reason: 'PAYFAST_PASSPHRASE not set in live mode', data };
  const expected = md5(passphrase ? `${paramString}&passphrase=${pfEncode(passphrase.trim())}` : paramString);
  if (!sameText(expected, String(data.signature ?? '').toLowerCase())) return { ok: false, reason: 'bad signature', data };
  if (data.merchant_id !== merchant().id) return { ok: false, reason: 'wrong merchant', data };
  const res = await fetch(validateUrl(), {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: paramString,
    signal: AbortSignal.timeout(15_000),
  });
  const text = (await res.text()).trim();
  if (text !== 'VALID') return { ok: false, reason: `validate said ${text.slice(0, 40)}`, data };
  return { ok: true, data };
}

/** Cancel a recurring subscription (no further debits) through the PayFast API. */
export async function cancelSubscription(token: string): Promise<void> {
  const { id, passphrase } = merchant();
  const headers: Record<string, string> = {
    'merchant-id': id,
    version: 'v1',
    timestamp: new Date().toISOString().slice(0, 19),
  };
  // API signature: all header (+ body) values plus the passphrase, sorted by key, urlencoded, md5.
  const sigData: Record<string, string> = { ...headers, ...(passphrase ? { passphrase } : {}) };
  const sig = md5(Object.keys(sigData).sort().map((k) => `${k}=${pfEncode(sigData[k])}`).join('&'));
  const url = `https://api.payfast.co.za/subscriptions/${encodeURIComponent(token)}/cancel${sandbox() ? '?testing=true' : ''}`;
  const res = await fetch(url, { method: 'PUT', headers: { ...headers, signature: sig }, signal: AbortSignal.timeout(15_000) });
  if (!res.ok) throw new Error(`PayFast cancel failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
}

/** PayFast frequency codes. */
export const frequency = (billing: string) => (billing === 'year' ? '6' : '3');
