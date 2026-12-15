// Email via Resend (https://resend.com). Without RESEND_API_KEY, emails are logged instead of sent.
import { env, secret, SITE_URL } from './common.ts';

export interface Mail { to: string | string[]; subject: string; heading: string; lines: string[]; cta?: { label: string; url: string }; replyTo?: string }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Simple branded HTML email (works in Gmail/Outlook: tables + inline styles). Lines may contain **bold**. */
function html(m: Mail): string {
  const body = m.lines.map((l) => `<p style="margin:0 0 12px;font:15px/1.55 Arial,sans-serif;color:#2a2116">${esc(l).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>')}</p>`).join('');
  const cta = m.cta ? `<p style="margin:20px 0 4px"><a href="${esc(m.cta.url)}" style="display:inline-block;background:#e0a91b;color:#1a1206;font:bold 15px Arial,sans-serif;text-decoration:none;padding:12px 22px;border-radius:999px">${esc(m.cta.label)}</a></p>` : '';
  return `<!doctype html><html><body style="margin:0;background:#f4efe6">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4efe6;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;overflow:hidden">
<tr><td style="background:#0b0906;padding:18px 24px;font:italic 26px Georgia,serif;color:#f5c84c">Zephyr <span style="font:bold 11px Arial,sans-serif;letter-spacing:3px;color:#f3ead8">CONSULTING</span></td></tr>
<tr><td style="padding:26px 24px 18px"><h1 style="margin:0 0 14px;font:bold 22px Georgia,serif;color:#1a1206">${esc(m.heading)}</h1>${body}${cta}</td></tr>
<tr><td style="padding:14px 24px 22px;font:12px Arial,sans-serif;color:#8a7a60;border-top:1px solid #eee3cf">Zephyr Consulting · <a href="${SITE_URL}" style="color:#8a5a1c">${SITE_URL.replace(/^https?:\/\//, '')}</a> · A gentle breeze of wealth</td></tr>
</table></td></tr></table></body></html>`;
}

const text = (m: Mail) => [m.heading, '', ...m.lines.map((l) => l.replace(/\*\*/g, '')), m.cta ? `\n${m.cta.label}: ${m.cta.url}` : ''].join('\n');

/** Resolves true only when Resend accepted the email. */
export async function sendMail(m: Mail): Promise<boolean> {
  const key = await secret('RESEND_API_KEY', 'resend_api_key');
  const from = env('MAIL_FROM', 'Zephyr Consulting <noreply@zephyrconsulting.co.za>');
  if (!key) { console.log(`[mail] RESEND_API_KEY not set; would send "${m.subject}" to ${m.to}`); return false; }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: m.to, subject: m.subject, html: html(m), text: text(m), ...(m.replyTo ? { reply_to: m.replyTo } : {}) }),
  });
  if (!res.ok) console.error(`[mail] send failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  return res.ok;
}
