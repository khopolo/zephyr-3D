// POST { order_id } (signed-in customer) → the signed PayFast form for that order: { url, fields: [[name, value], ...] }.
// The browser posts the form to PayFast. The amount comes from the order row (set by the database from
// product_plans), so it can't be changed in the browser; PayFast also rejects a tampered form (signature).
import { admin, asUser, cors, env, fail, json, SITE_URL } from '../_shared/common.ts';
import { checkoutSignature, FIELD_ORDER, frequency, merchant, processUrl } from '../_shared/payfast.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('POST only', 405);
  const me = await asUser(req);
  if (!me) return fail('Please sign in first.', 401);

  let orderId = '';
  try { orderId = String((await req.json()).order_id ?? ''); } catch { /* empty body */ }
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return fail('Missing order.');

  // Read as the customer: RLS guarantees it's their own order.
  const { data: order, error } = await me.db.from('orders')
    .select('id, item_slug, item_name, price_label, amount, billing, status, plan_id').eq('id', orderId).maybeSingle();
  if (error || !order) return fail('Order not found.', 404);
  if (!['pending', 'awaiting_payment'].includes(order.status)) return fail('This order has already been paid or closed.');
  // SafeSpace is subscribed to inside the Android app (its own PayFast subscription), never here.
  if (order.item_slug === 'safespace') return fail('SafeSpace is subscribed to inside the app. Download it from the SafeSpace page.');
  if (!order.amount) return fail('This order can’t be paid online. We’ll email you payment details.');

  const m = merchant();
  if (!m.id || !m.key) return fail('Online payments aren’t set up yet.', 503);

  const meta = me.user.user_metadata ?? {};
  const [first, ...rest] = String(meta.full_name || meta.name || '').trim().split(/\s+/);
  const amount = Number(order.amount).toFixed(2);
  const values: Record<string, string> = {
    merchant_id: m.id,
    merchant_key: m.key,
    return_url: `${SITE_URL}/checkout/complete/?order=${order.id}`,
    cancel_url: `${SITE_URL}/checkout/?item=${encodeURIComponent(order.item_slug)}&cancelled=1`,
    notify_url: `${env('SUPABASE_URL')}/functions/v1/payfast-itn`,
    name_first: (first || '').slice(0, 100),
    name_last: rest.join(' ').slice(0, 100),
    email_address: me.user.email ?? '',
    m_payment_id: order.id,
    amount,
    item_name: String(order.item_name ?? 'Zephyr order').slice(0, 100),
    item_description: String(order.price_label ?? '').slice(0, 255),
    custom_str1: me.user.id,
  };
  if (order.billing === 'month' || order.billing === 'year') {
    Object.assign(values, {
      subscription_type: '1',
      billing_date: new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Johannesburg' }), // YYYY-MM-DD
      recurring_amount: amount,
      frequency: frequency(order.billing),
      cycles: '0', // until cancelled
    });
  }
  const fields = FIELD_ORDER.filter((k) => values[k] !== undefined && values[k] !== '').map((k) => [k, values[k]] as [string, string]);
  fields.push(['signature', checkoutSignature(fields, m.passphrase)]);

  await admin().from('orders').update({ status: 'awaiting_payment' }).eq('id', order.id).eq('status', 'pending');
  return json({ url: processUrl(), fields });
});
