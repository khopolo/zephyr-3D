// Email alerts for new orders, tickets and ticket replies. Called by database triggers (pg_net) with
// { table, id } and the shared secret in x-notify-secret (verify_jwt = false; the secret is the auth).
import { admin, company, day, fail, json, rand, secret as getSecret, SITE_URL, STAFF_EMAIL } from '../_shared/common.ts';
import { sendMail } from '../_shared/mail.ts';
import { sameText } from '../_shared/payfast.ts';

const CATEGORY: Record<string, string> = { technical: 'Something isn’t working', licence: 'Licence help', billing: 'Billing or refund', account: 'Account or sign-in', other: 'Other' };
const clip = (s: string, n = 1200) => (s.length > n ? s.slice(0, n) + '…' : s);

Deno.serve(async (req) => {
  const secret = await getSecret('NOTIFY_SECRET', 'notify_secret');
  if (!secret || !sameText(req.headers.get('x-notify-secret') ?? '', secret)) return fail('Forbidden', 403);
  const { table, id } = await req.json().catch(() => ({}));
  const db = admin();

  if (table === 'orders') {
    const { data: o } = await db.from('orders').select('ref, email, item_name, price_label, amount, note, created_at').eq('id', id).maybeSingle();
    if (!o) return json({ skipped: true });
    await sendMail({
      to: STAFF_EMAIL, replyTo: o.email ?? undefined, subject: `🛒 New order ${o.ref}: ${o.item_name}`, heading: 'New order',
      lines: [
        `**${o.email}** ordered **${o.item_name}**${o.price_label ? ` (${o.price_label})` : ''}.`,
        `Order ${o.ref} · ${day(o.created_at)}`,
        ...(o.note ? [`Customer note: ${o.note}`] : []),
        o.amount ? `Online payment of ${rand(o.amount)} is in progress; you'll get a "Paid" email when PayFast confirms it.`
                 : 'This product has no online price: email the customer payment details, then record the payment in Supabase → transactions.',
      ],
    });
  } else if (table === 'support_tickets') {
    const { data: t } = await db.from('support_tickets').select('ref, email, category, product, subject, message').eq('id', id).maybeSingle();
    if (!t) return json({ skipped: true });
    await sendMail({
      to: STAFF_EMAIL, replyTo: t.email ?? undefined, subject: `🎫 New ticket ${t.ref}: ${t.subject}`, heading: 'New support ticket',
      lines: [`From **${t.email}** · ${CATEGORY[t.category] ?? t.category}${t.product ? ` · ${t.product}` : ''}`, `**${t.subject}**`, clip(t.message),
        'Reply by adding a row to Supabase → ticket_messages (ticket ' + t.ref + '), or email the customer directly.'],
    });
    if (t.email) await sendMail({
      to: t.email, replyTo: company.email, subject: `We've received your ticket ${t.ref}`, heading: 'Thanks, we’re on it',
      lines: [`We've logged your ticket **${t.ref}**: “${t.subject}”.`, 'Our team replies within one business day (Mon – Fri, 08:00 – 17:00 SAST). You can follow and reply to it from your account.'],
      cta: { label: 'View my tickets', url: `${SITE_URL}/account/#support` },
    });
  } else if (table === 'ticket_messages') {
    const { data: m } = await db.from('ticket_messages').select('author, body, ticket_id').eq('id', id).maybeSingle();
    if (!m) return json({ skipped: true });
    const { data: t } = await db.from('support_tickets').select('ref, email, subject').eq('id', m.ticket_id).maybeSingle();
    if (!t) return json({ skipped: true });
    if (m.author === 'customer') {
      await sendMail({ to: STAFF_EMAIL, replyTo: t.email ?? undefined, subject: `↩ Reply on ${t.ref}: ${t.subject}`, heading: 'Customer replied on a ticket',
        lines: [`**${t.email}** replied on ticket ${t.ref} (“${t.subject}”):`, clip(m.body)] });
    } else if (t.email) {
      await sendMail({ to: t.email, replyTo: company.email, subject: `Zephyr support replied to ${t.ref}`, heading: 'We’ve replied to your ticket',
        lines: [`On your ticket **${t.ref}** (“${t.subject}”), our support team wrote:`, clip(m.body), 'Reply from your account so the whole conversation stays together.'],
        cta: { label: 'Reply in my account', url: `${SITE_URL}/account/#support` } });
    }
  } else {
    return fail('Unknown table');
  }
  return json({ ok: true });
});
