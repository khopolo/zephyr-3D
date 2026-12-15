// Email via Resend (https://resend.com). Without RESEND_API_KEY, emails are logged instead of sent.
import { company, env, secret, SITE_URL } from './common.ts';

export interface Mail { to: string | string[]; subject: string; heading: string; lines: string[]; cta?: { label: string; url: string }; replyTo?: string }

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Simple branded HTML email (works in Gmail/Outlook: tables + inline styles). Lines may contain **bold**. */
function html(m: Mail): string {
  const body = m.lines.map((l) => `<p style="margin:0 0 12px;font:15px/1.55 Arial,sans-serif;color:#1b2333">${esc(l).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>')}</p>`).join('');
  const cta = m.cta ? `<p style="margin:20px 0 4px"><a href="${esc(m.cta.url)}" style="display:inline-block;background:#f5c03a;color:#02112f;font:bold 15px Arial,sans-serif;text-decoration:none;padding:12px 22px;border-radius:999px">${esc(m.cta.label)}</a></p>` : '';
  const link = (href: string, label: string) => `<a href="${href}" style="color:#0b3a82">${label}</a>`;
  // The banner is the company email signature without a person's name (public/email/ on the website).
  return `<!doctype html><html><body style="margin:0;background:#eef1f6">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef1f6;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:14px;overflow:hidden">
<tr><td bgcolor="#02112f" style="background:#02112f;border-bottom:3px solid #f5c03a;padding:18px 24px;font:italic 26px Georgia,serif;color:#f5c03a">Zephyr <span style="font:bold 11px Arial,sans-serif;letter-spacing:3px;color:#ffffff">CONSULTING</span></td></tr>
<tr><td style="padding:26px 24px 18px"><h1 style="margin:0 0 14px;font:bold 22px Georgia,serif;color:#02112f">${esc(m.heading)}</h1>${body}${cta}</td></tr>
<tr><td bgcolor="#02112f" style="padding:0;background:#02112f;line-height:0"><a href="${SITE_URL}"><img src="https://zephyrconsulting.co.za/email/signature-company.jpg" width="600" alt="Zephyr Consulting (Pty) Ltd. Your Business. Our Support." style="display:block;width:100%;height:auto;border:0;color:#f5c03a;font:bold 16px/60px Georgia,serif"></a></td></tr>
<tr><td style="padding:14px 24px 20px;font:12px/1.7 Arial,sans-serif;color:#4a5568">${esc(company.name)} &middot; Reg. No. ${esc(company.regNo)}<br>${link('mailto:' + esc(company.email), esc(company.email))} &middot; ${link(SITE_URL, SITE_URL.replace(/^https?:\/\//, ''))} &middot; ${link('https://www.linkedin.com/company/zephyr-consulting-sa/', 'LinkedIn')} &middot; ${link('https://www.tiktok.com/@zephyr_consulting', 'TikTok')}</td></tr>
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
