// POST { subscription_id } (signed-in customer): turn auto-renew off. For card (PayFast) subscriptions this cancels
// the recurring debit at PayFast; the plan stays active until current_period_end, then the daily job ends it.
import { admin, asUser, cors, day, fail, json, STAFF_EMAIL } from '../_shared/common.ts';
import { cancelSubscription } from '../_shared/payfast.ts';
import { sendMail } from '../_shared/mail.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('POST only', 405);
  const me = await asUser(req);
  if (!me) return fail('Please sign in first.', 401);

  let id = '';
  try { id = String((await req.json()).subscription_id ?? ''); } catch { /* empty body */ }

  // Ownership check through RLS (customer client), token read with the service client (not exposed to the browser).
  const { data: mine } = await me.db.from('subscriptions').select('id').eq('id', id).maybeSingle();
  if (!mine) return fail('Subscription not found.', 404);
  const db = admin();
  const { data: sub } = await db.from('subscriptions')
    .select('id, ref, item_name, plan, status, provider, provider_token, cancel_at_period_end, current_period_end').eq('id', id).single();
  if (!sub || !['trialing', 'active', 'past_due'].includes(sub.status)) return fail('This subscription isn’t active.');
  if (sub.cancel_at_period_end) return json({ ok: true });

  if (sub.provider === 'payfast' && sub.provider_token) {
    try { await cancelSubscription(sub.provider_token); }
    catch (e) { console.error(e); return fail('We couldn’t reach the payment provider. Please try again in a few minutes, or log a billing ticket.', 502); }
  }
  await db.from('subscriptions').update({ cancel_at_period_end: true }).eq('id', sub.id);

  await sendMail({
    to: STAFF_EMAIL, subject: `Auto-renew off: ${sub.item_name} ${sub.plan} (${sub.ref})`, heading: 'A customer turned auto-renew off',
    lines: [`**${me.user.email}** turned auto-renew off for ${sub.item_name} — ${sub.plan} (${sub.ref}).`,
      sub.current_period_end ? `It stays active until ${day(sub.current_period_end)}.` : 'No end date was set on this subscription; please check it.',
      sub.provider === 'payfast' ? 'The PayFast recurring debit has been cancelled.' : 'This is a manually billed plan: don’t invoice it again.'],
  });
  return json({ ok: true });
});
