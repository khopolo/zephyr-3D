// PayFast ITN (Instant Transaction Notification) endpoint. PayFast posts here after every payment, including each
// subscription renewal and cancellation. No user JWT (verify_jwt = false); trust comes from verifyItn():
// signature + merchant id + PayFast's own /validate confirmation, and below, the amount must match the order.
// Idempotent: a payment already recorded (same pf_payment_id) is ignored, so PayFast retries are harmless.
import { addPeriod, admin, company, day, rand, SITE_URL, STAFF_EMAIL } from '../_shared/common.ts';
import { verifyItn } from '../_shared/payfast.ts';
import { sendMail } from '../_shared/mail.ts';

const ok = () => new Response('OK', { status: 200 });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('POST only', { status: 405 });
  const raw = await req.text();
  const { ok: valid, reason, data } = await verifyItn(raw);
  if (!valid) {
    console.error(`[itn] rejected (${reason}) m_payment_id=${data.m_payment_id} pf_payment_id=${data.pf_payment_id}`);
    return new Response('Invalid', { status: 400 });
  }

  const db = admin();
  const status = data.payment_status;              // COMPLETE | CANCELLED | FAILED | PENDING
  const token = data.token || null;                 // present for subscriptions
  const gross = Number(data.amount_gross);
  const pfId = data.pf_payment_id;

  const { data: order } = await db.from('orders')
    .select('id, ref, user_id, email, item_slug, item_name, price_label, amount, billing, status, plan_id')
    .eq('id', data.m_payment_id).maybeSingle();
  if (!order) { console.error(`[itn] unknown order ${data.m_payment_id}`); return ok(); }

  const { data: existingSub } = token
    ? await db.from('subscriptions').select('id, ref, current_period_end, status, plan, cancel_at_period_end').eq('provider_token', token).maybeSingle()
    : { data: null };

  if (status === 'CANCELLED') {
    // Subscription cancelled at PayFast: no more debits, plan runs until the paid period ends.
    if (existingSub) await db.from('subscriptions').update({ cancel_at_period_end: true }).eq('id', existingSub.id);
    return ok();
  }

  if (status === 'FAILED') {
    if (existingSub) await db.from('subscriptions').update({ status: 'past_due' }).eq('id', existingSub.id);
    await sendMail({ to: STAFF_EMAIL, subject: `Payment failed: ${order.ref}`, heading: 'A card payment failed',
      lines: [`Order **${order.ref}** (${order.item_name}) for ${order.email}.`, `PayFast reference ${pfId}. Amount ${rand(gross)}.`] });
    return ok();
  }

  if (status !== 'COMPLETE') return ok();

  if (!order.amount || Math.abs(gross - Number(order.amount)) > 0.01) {
    console.error(`[itn] amount mismatch on ${order.ref}: paid ${gross}, expected ${order.amount}`);
    await sendMail({ to: STAFF_EMAIL, subject: `Check payment: amount mismatch on ${order.ref}`, heading: 'Payment amount didn’t match',
      lines: [`PayFast reported ${rand(gross)} for order **${order.ref}**, which should be ${rand(order.amount ?? 0)}.`, `PayFast reference ${pfId}. Nothing was recorded; please check it in the PayFast dashboard.`] });
    return ok();
  }

  const { data: dup } = await db.from('transactions').select('id').eq('provider_payment_id', pfId).maybeSingle();
  if (dup) return ok();

  // Subscriptions: first payment creates it, later ones extend it.
  let subId: string | null = null, renewal = false, periodEnd: Date | null = null;
  if (order.billing === 'month' || order.billing === 'year') {
    if (existingSub && ['cancelled', 'expired'].includes(existingSub.status)) {
      // PayFast should have stopped debiting (e.g. the account was deleted). Record the money, keep the
      // subscription ended, and ask staff to refund.
      subId = existingSub.id;
      await sendMail({ to: STAFF_EMAIL, subject: `Refund needed: payment on ended subscription ${existingSub.ref}`, heading: 'Payment received on an ended subscription',
        lines: [`PayFast took ${rand(gross)} (reference ${pfId}) on subscription **${existingSub.ref}**, which is ${existingSub.status}.`, 'It was NOT re-activated. Refund the customer in the PayFast dashboard and check the recurring debit is cancelled there.'] });
    } else if (existingSub) {
      renewal = true;
      const base = existingSub.current_period_end && new Date(existingSub.current_period_end) > new Date() ? new Date(existingSub.current_period_end) : new Date();
      periodEnd = addPeriod(base, order.billing);
      await db.from('subscriptions').update({ status: 'active', current_period_end: periodEnd.toISOString() }).eq('id', existingSub.id);
      subId = existingSub.id;
    } else {
      const { data: plan } = order.plan_id ? await db.from('product_plans').select('name').eq('id', order.plan_id).maybeSingle() : { data: null };
      periodEnd = addPeriod(new Date(), order.billing);
      const { data: sub, error } = await db.from('subscriptions').insert({
        user_id: order.user_id, email: order.email, item_slug: order.item_slug, item_name: order.item_name,
        plan: plan?.name ?? order.price_label ?? 'Subscription', price_label: order.price_label, plan_id: order.plan_id,
        amount: order.amount, billing: order.billing, provider: 'payfast', provider_token: token,
        status: 'active', current_period_end: periodEnd.toISOString(), order_id: order.id,
      }).select('id').single();
      if (error) console.error(`[itn] subscription insert failed: ${error.message}`);
      subId = sub?.id ?? null;
    }
  }

  const { data: tx, error: txErr } = await db.from('transactions').insert({
    user_id: order.user_id, order_id: order.id, subscription_id: subId, kind: 'payment', amount: gross,
    currency: 'ZAR', status: 'succeeded', method: 'Card (PayFast)', provider: 'payfast', provider_payment_id: pfId,
    fee: data.amount_fee ? Math.abs(Number(data.amount_fee)) : null, net: data.amount_net ? Number(data.amount_net) : null,
    description: renewal ? `${order.item_name} renewal` : String(order.price_label ?? order.item_name),
  }).select('id, document_no').single();
  if (txErr) {
    // Unique violation = a concurrent retry already recorded it.
    if (txErr.code !== '23505') console.error(`[itn] transaction insert failed: ${txErr.message}`);
    return ok();
  }

  if (!['paid', 'fulfilled'].includes(order.status)) {
    await db.from('orders').update({ status: 'paid', paid_at: new Date().toISOString() }).eq('id', order.id);
  }

  // Emails: receipt to the customer, alert to staff.
  const what = renewal ? `${order.item_name} renewal` : order.item_name;
  if (order.email) {
    await sendMail({
      to: order.email, replyTo: company.email,
      subject: `Payment received: ${what} (${tx.document_no})`,
      heading: 'Thank you, payment received',
      lines: [
        `We've received your payment of **${rand(gross)}** for **${what}**.`,
        `Invoice number: **${tx.document_no}** · Order ${order.ref}`,
        ...(periodEnd ? [`Your plan is active until ${day(periodEnd)} and renews automatically. You can turn auto-renew off any time in your account.`] : []),
        'You can download your invoice from your account.',
      ],
      cta: { label: 'View my account', url: `${SITE_URL}/account/#orders` },
    });
  }
  await sendMail({
    to: STAFF_EMAIL, subject: `💳 Paid: ${what} · ${rand(gross)} (${order.ref})`, heading: renewal ? 'Subscription renewed' : 'New online payment',
    lines: [`**${order.email}** paid **${rand(gross)}** for ${what}.`, `Order ${order.ref} · Invoice ${tx.document_no} · PayFast ${pfId}`,
      renewal ? 'Nothing to do.' : 'If this product needs activating or delivering, do it now and mark the order fulfilled.'],
  });
  return ok();
});
