// Small helpers shared by the account-only pages (ticket, checkout, account).
import { contact } from '../data/site.js';

/** Shown in place of the page when Supabase isn't configured, so accounts can't work yet. */
export function gateNotLive() {
  const g = document.querySelector('[data-gate]');
  if (!g) return;
  g.innerHTML = `Customer accounts aren't switched on yet. In the meantime, please <a href="/contact/">contact us</a> or email <a href="mailto:${contact.email}">${contact.email}</a> and we'll help you directly.`;
}

const fmt = new Intl.DateTimeFormat('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });
export const date = (iso) => fmt.format(new Date(iso));
export const statusLabel = (s) => String(s || '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
