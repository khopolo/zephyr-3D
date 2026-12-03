// POST (signed-in customer): delete my account, safely.
// 1. Cancel every running PayFast subscription at PayFast, so no further debits happen.
//    If PayFast can't be reached, NOTHING is deleted and the customer is asked to try again.
// 2. Delete the account (public.delete_account, service role only): tickets go; orders, payments and
//    subscriptions stay for tax records but are anonymised.
// Requires the customer's password again in the browser before this is called (account.js).
import { admin, asUser, cors, fail, json, STAFF_EMAIL } from '../_shared/common.ts';
import { cancelSubscription } from '../_shared/payfast.ts';
import { sendMail } from '../_shared/mail.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('POST only', 405);
  const me = await asUser(req);
  if (!me) return fail('Please sign in first.', 401);

  const db = admin();
  const { data: subs, error } = await db.from('subscriptions')
    .select('id, ref, item_name, plan, provider, provider_token, cancel_at_period_end')
    .eq('user_id', me.user.id).in('status', ['trialing', 'active', 'past_due']);
  if (error) return fail('We couldn’t check your subscriptions. Nothing was deleted; please try again.', 500);

  for (const s of subs ?? []) {
    if (s.provider !== 'payfast' || !s.provider_token || s.cancel_at_period_end) continue;
    try {
      await cancelSubscription(s.provider_token);
      await db.from('subscriptions').update({ cancel_at_period_end: true }).eq('id', s.id);
    } catch (e) {
      console.error(`[delete-account] PayFast cancel failed for ${s.ref}: ${e}`);
      return fail('We couldn’t cancel your card subscription with PayFast, so your account was NOT deleted (to make sure you aren’t charged again). Please try again in a few minutes, or log a billing ticket.', 502);
    }
  }

  const { error: delError } = await db.rpc('delete_account', { p_user: me.user.id });
  if (delError) {
    console.error(`[delete-account] ${delError.message}`);
    return fail('Your subscriptions were cancelled, but deleting the account failed. Please try again or email info@zephyrconsulting.co.za.', 500);
  }
  await sendMail({
    to: STAFF_EMAIL, subject: 'Account deleted', heading: 'A customer deleted their account',
    lines: [`An account was deleted on request.`, subs?.length ? `${subs.length} subscription(s) were cancelled first (PayFast debits stopped).` : 'They had no running subscriptions.'],
  });
  return json({ ok: true });
});
