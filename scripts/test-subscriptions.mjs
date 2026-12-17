// Tests the subscription answers and wording shown under My account. Run: npm run test:subscriptions
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalise, fromWebsiteRow } from '../supabase/functions/_shared/subscriptions.ts';
import { renderSubscriptions, summary, money } from '../src/scripts/subscriptions-view.js';

const later = '2027-01-10T00:00:00.000Z', now = Date.parse('2026-12-17T10:00:00Z');
const raw = { plan: 'SafeSpace monthly', status: 'active', amountCents: 2500, currency: 'ZAR', interval: 'month', currentPeriodEnd: later, nextPaymentAt: later, autoRenew: true, accessUntil: later, payfastToken: 'secret-token', payments: [{ at: later, amountCents: 2500, status: 'paid', reference: '1' }] };
const one = (over = {}) => normalise('safespace', { subscriptions: [{ ...raw, ...over }] })[0];
const ok = (app, subscriptions = []) => ({ app, state: 'ok', subscriptions });

test('only known fields pass, and odd answers are refused', () => {
  assert.ok(!JSON.stringify(one()).includes('secret-token'));
  assert.equal(one({ nextPaymentAt: 'rubbish' }).nextPaymentAt, null);
  assert.throws(() => normalise('safespace', {}));
  assert.throws(() => normalise('safespace', { subscriptions: [{ status: 'hacked' }] }));
});
test('website rows', () => {
  const r = fromWebsiteRow({ ref: 'ZS-1', item_slug: 'ongoing-support', item_name: 'Support', plan: 'Monthly', status: 'active', amount: '150.50', billing: 'month', current_period_end: later, cancel_at_period_end: true });
  assert.deepEqual([r.status, r.amountCents, r.autoRenew], ['ending', 15050, false]);
});
test('wording', () => {
  assert.equal(money(199900), 'R1 999');
  assert.equal(money(3999), 'R39.99');
  assert.match(summary(one(), now), /Next payment on 10 Jan 2027/);
  assert.match(summary(one({ status: 'trialing', trialEndsAt: '2026-12-18T10:00:00Z' }), now), /1 day left/);
  assert.match(summary(one({ status: 'ending' }), now), /no more payments.*until 10 Jan 2027/);
  assert.match(summary(one({ status: 'past_due' }), now), /didn't go through/);
});
test('page: escapes text, and never claims "none" when an app could not be checked', () => {
  const page = (apps) => renderSubscriptions({ email: 'a@b.test', apps, website: ok('website') });
  const r = page([ok('safespace', [one({ plan: '<img src=x>' })])]);
  assert.ok(!r.html.includes('<img') && r.current === 1 && r.complete);
  assert.match(page([ok('safespace')]).html, /No subscriptions found for/);
  const partial = page([{ app: 'docuflow', state: 'unavailable', subscriptions: [] }, { app: 'patrolmate', state: 'not_connected', subscriptions: [] }]);
  assert.ok(!partial.complete);
  assert.match(partial.html, /in the apps we could check/);
  assert.match(partial.html, /couldn't check DocuFlow AI/);
  assert.match(partial.html, /PatrolMate SA: subscriptions can't be shown here yet/);
});
