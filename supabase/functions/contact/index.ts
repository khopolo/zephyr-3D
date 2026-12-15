// Website contact form: saves the message, then emails it to staff. Public (verify_jwt = false), so it validates
// everything and limits how many messages are accepted. It reports success only once the email has been accepted.
import { admin, cors, fail, json, secret, STAFF_EMAIL } from '../_shared/common.ts';
import { sendMail } from '../_shared/mail.ts';

const PER_SENDER_HOUR = 5;
const ALL_HOUR = 60;
const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;
const oneLine = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const SORRY = `We couldn't send your message just now. Please try again in a few minutes, or email ${STAFF_EMAIL}.`;

async function hash(value: string): Promise<string> {
  const salt = await secret('NOTIFY_SECRET', 'notify_secret');
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${value}`));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return fail('Method not allowed', 405);
  try {
    const raw = await req.text();
    if (raw.length > 20000) return fail('Your message is too long.', 413);
    let b: Record<string, unknown>;
    try { b = JSON.parse(raw) ?? {}; } catch { return fail('Invalid request'); }

    const name = oneLine(b.name), email = oneLine(b.email).toLowerCase(), topic = oneLine(b.topic) || 'General enquiry';
    const message = typeof b.message === 'string' ? b.message.trim() : '';
    if (oneLine(b.extra)) return fail(SORRY); // hidden field: only bots fill it in
    if (!name || name.length > 100) return fail('Please enter your name.');
    if (email.length > 254 || !EMAIL.test(email)) return fail('Please enter a valid email address.');
    if (topic.length > 120) return fail('Please choose a topic.');
    if (!message) return fail('Please enter a message.');
    if (message.length > 5000) return fail('Please keep your message under 5,000 characters.');

    const db = admin();
    const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
    const sender_hash = ip ? await hash(ip) : null;
    const hourAgo = new Date(Date.now() - 3600e3).toISOString();
    // The sender hash is only for this limit, so drop it after a day.
    await db.from('contact_messages').update({ sender_hash: null }).lt('created_at', new Date(Date.now() - 86400e3).toISOString()).not('sender_hash', 'is', null);
    const recent = () => db.from('contact_messages').select('id', { count: 'exact', head: true }).gte('created_at', hourAgo);
    const [all, byEmail, byIp] = await Promise.all([
      recent(), recent().eq('email', email), sender_hash ? recent().eq('sender_hash', sender_hash) : Promise.resolve({ count: 0, error: null }),
    ]);
    const err = all.error ?? byEmail.error ?? byIp.error;
    if (err) throw new Error(err.message);
    if ((all.count ?? 0) >= ALL_HOUR || (byEmail.count ?? 0) >= PER_SENDER_HOUR || (byIp.count ?? 0) >= PER_SENDER_HOUR) {
      return fail(`You've sent several messages already. Please try again later, or email ${STAFF_EMAIL}.`, 429);
    }

    const { data: row, error } = await db.from('contact_messages').insert({ name, email, topic, message, sender_hash }).select('id').single();
    if (error) throw new Error(error.message);

    const sent = await sendMail({
      to: STAFF_EMAIL, replyTo: email, subject: `Website message: ${topic} (${name})`, heading: topic,
      lines: [`From **${name}** · ${email}`, message, 'Reply to this email to answer them directly.'],
    });
    if (!sent) return fail(SORRY, 502);
    await db.from('contact_messages').update({ emailed_at: new Date().toISOString() }).eq('id', row.id);
    return json({ ok: true });
  } catch (e) {
    console.error('[contact]', e instanceof Error ? e.message : e);
    return fail(SORRY, 500);
  }
});
