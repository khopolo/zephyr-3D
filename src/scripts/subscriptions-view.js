// What My account → Subscriptions says. Turns the my-subscriptions answer into HTML; no network or page access,
// so scripts/test-subscriptions.mjs can test the wording. All values from the server are escaped.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = new Intl.DateTimeFormat('en-ZA', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Johannesburg' });
const date = (iso) => fmt.format(new Date(iso));

/** Where each app's subscription is managed. Keep in line with section 13 of the Terms. */
export const APPS = {
  safespace: { name: 'SafeSpace', page: '/products/safespace/', manage: 'In the SafeSpace app: Profile → Subscription.' },
  docuflow: { name: 'DocuFlow AI', page: '/products/docuflow/', manage: 'In DocuFlow AI: Settings → Plan.' },
  patrolmate: { name: 'PatrolMate SA', page: '/products/patrolmate/', manage: 'In PatrolMate SA: the firm owner opens Billing.' },
};
const LABELS = { trialing: 'Free trial', active: 'Active', ending: 'Cancelled, still active', past_due: 'Payment failed', trial_ended: 'Trial ended', expired: 'Expired', cancelled: 'Cancelled' };
export const isCurrent = (s) => ['trialing', 'active', 'ending', 'past_due'].includes(s.status);

export function money(cents, currency = 'ZAR') {
  if (cents == null) return '';
  const [whole, dec] = (cents / 100).toFixed(2).split('.');
  return `${currency === 'ZAR' ? 'R' : currency + ' '}${whole.replace(/\B(?=(\d{3})+$)/g, ' ')}${dec === '00' ? '' : '.' + dec}`;
}

/** One plain sentence: what this status means for the customer. */
export function summary(s, now = Date.now()) {
  const until = s.accessUntil || s.currentPeriodEnd;
  const days = (iso) => Math.max(0, Math.ceil((Date.parse(iso) - now) / 864e5));
  switch (s.status) {
    case 'trialing': return s.trialEndsAt ? `Your free trial ends on ${date(s.trialEndsAt)} (${days(s.trialEndsAt)} ${days(s.trialEndsAt) === 1 ? 'day' : 'days'} left). Subscribe in the app to keep the paid features.` : 'You are on a free trial.';
    case 'active':
      if (s.nextPaymentAt) return `Renews automatically. Next payment on ${date(s.nextPaymentAt)}.`;
      if (!until) return 'Your subscription is active.';
      return s.autoRenew ? `Paid until ${date(until)}, then renews automatically.` : `Paid until ${date(until)}.`;
    case 'ending': return `You cancelled this subscription, so there are no more payments.${until ? ` You keep the paid features until ${date(until)}.` : ''}`;
    case 'past_due': return `Your last payment didn't go through.${until ? ` Paid features stay on until ${date(until)}.` : ''} Check your payment details in the app to avoid losing them.`;
    case 'trial_ended': return `Your free trial${s.trialEndsAt ? ` ended on ${date(s.trialEndsAt)}` : ' has ended'}. Subscribe in the app to use the paid features.`;
    case 'expired': return `This subscription ended${s.currentPeriodEnd ? ` on ${date(s.currentPeriodEnd)}` : ''}. Subscribe again in the app to use the paid features.`;
    default: return `This subscription was cancelled${s.currentPeriodEnd ? ` and ended on ${date(s.currentPeriodEnd)}` : ''}.`;
  }
}

function card(s) {
  const app = APPS[s.app];
  const price = s.amountCents == null ? '' : `${money(s.amountCents, s.currency)}${s.interval ? ` per ${s.interval}` : ''}`;
  const priceLabel = isCurrent(s) && s.status !== 'trialing' && s.status !== 'ending' ? 'Price' : s.status === 'ending' ? 'Price (no longer charged)' : 'Price if you subscribe';
  const facts = [
    [priceLabel, price],
    ['Next payment', s.nextPaymentAt && date(s.nextPaymentAt)],
    ['Automatic renewal', s.status === 'trialing' ? '' : isCurrent(s) ? (s.autoRenew ? 'On' : 'Off') : ''],
    [s.status === 'trialing' ? 'Trial ends' : 'Access until', isCurrent(s) && !(s.status === 'active' && s.autoRenew) && s.accessUntil && date(s.accessUntil)],
  ].filter(([, v]) => v);
  return `<article class="sub-card">
    <div class="acct-head"><div><h3>${esc(app?.name ?? s.plan)}</h3><p class="fine">${esc([app && s.plan, s.detail].filter(Boolean).join(' · '))}</p></div><em class="pill s-${esc(s.status)}">${esc(LABELS[s.status] ?? s.status)}</em></div>
    <p>${esc(summary(s))}</p>
    ${facts.length ? `<dl class="sub-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
    ${s.payments.length ? `<details><summary>Payments (${s.payments.length})</summary><div class="acct-list">${s.payments.map((p) => `
      <div class="acct-row"><div><b>${esc(money(p.amountCents, s.currency))}</b><span>${date(p.at)}${p.reference ? ` · Ref ${esc(p.reference)}` : ''}</span></div><em class="pill s-${esc(p.status)}">${p.status === 'paid' ? 'Paid' : p.status === 'failed' ? 'Failed' : 'Other'}</em></div>`).join('')}</div></details>` : ''}
    <p class="fine">${app ? `<b>To change or cancel:</b> ${esc(app.manage)} <a href="${app.page}">About ${esc(app.name)}</a> · ` : ''}<a href="/support/ticket/">Get billing help</a></p>
  </article>`;
}

/** @returns {{ html: string, current: number, complete: boolean }} complete = every app answered */
export function renderSubscriptions(data) {
  const groups = [...data.apps, data.website];
  const all = groups.flatMap((g) => g.subscriptions);
  const order = ['past_due', 'trialing', 'active', 'ending', 'trial_ended', 'expired', 'cancelled'];
  all.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  const names = (state) => groups.filter((g) => g.state === state).map((g) => APPS[g.app]?.name ?? 'other Zephyr services');
  const list = (n) => (n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : n[0]);
  const down = names('unavailable'), off = names('not_connected');
  const complete = !down.length && !off.length;
  const notes = [
    down.length && `<p class="auth-msg" data-kind="err" role="status">We couldn't check ${esc(list(down))} just now. <button type="button" class="linkish" data-subs-retry>Try again</button></p>`,
    off.length && `<p class="fine">${esc(list(off))}: subscriptions can't be shown here yet. Please check inside the app.</p>`,
  ].filter(Boolean).join('');
  const none = all.length ? '' : `<p>${complete ? 'No subscriptions found' : 'No subscriptions found in the apps we could check'} for <b>${esc(data.email)}</b>.</p>`;
  return { html: all.map(card).join('') + none + notes, current: all.filter(isCurrent).length, complete };
}
