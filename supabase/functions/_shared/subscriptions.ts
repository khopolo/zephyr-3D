// Turns what our apps answer about a customer's subscription into one safe, predictable shape.
// Pure (no imports), so scripts/test-subscriptions.mjs can test it with plain Node.

export type Payment = { at: string; amountCents: number | null; status: string; reference: string };
export type Subscription = {
  app: string; plan: string; detail: string | null; status: string;
  amountCents: number | null; currency: string; interval: string | null;
  trialEndsAt: string | null; currentPeriodEnd: string | null; nextPaymentAt: string | null;
  autoRenew: boolean; accessUntil: string | null; payments: Payment[];
};

/** The apps that keep their own subscriptions. Vault holds lookup_url_<slug> and lookup_secret_<slug>. */
export const LOOKUP_APPS = ['safespace', 'docuflow', 'patrolmate'];
export const STATUSES = ['trialing', 'active', 'ending', 'past_due', 'trial_ended', 'expired', 'cancelled'];

const text = (v: unknown, max = 160) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const iso = (v: unknown) => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null);
const cents = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : null);

/** Only known fields get through, so a mistake in an app can't leak anything extra to the browser. */
export function normalise(app: string, body: unknown): Subscription[] {
  const list = (body as { subscriptions?: unknown } | null)?.subscriptions;
  if (!Array.isArray(list)) throw new Error('unexpected answer');
  return list.slice(0, 20).map((s) => {
    if (!STATUSES.includes(s?.status)) throw new Error('unknown status');
    return {
      app,
      plan: text(s.plan) ?? 'Subscription',
      detail: text(s.detail),
      status: s.status,
      amountCents: cents(s.amountCents),
      currency: text(s.currency, 3) ?? 'ZAR',
      interval: ['month', 'year'].includes(s.interval) ? s.interval : null,
      trialEndsAt: iso(s.trialEndsAt),
      currentPeriodEnd: iso(s.currentPeriodEnd),
      nextPaymentAt: iso(s.nextPaymentAt),
      autoRenew: s.autoRenew === true,
      accessUntil: iso(s.accessUntil),
      payments: (Array.isArray(s.payments) ? s.payments : []).slice(0, 12)
        .filter((p: Record<string, unknown>) => iso(p?.at))
        .map((p: Record<string, unknown>) => ({
          at: iso(p.at)!, amountCents: cents(p.amountCents),
          status: ['paid', 'failed'].includes(p.status as string) ? p.status as string : 'other',
          reference: text(p.reference, 80) ?? '',
        })),
    };
  });
}

/** A row of the website's own subscriptions table (arrangements our staff record here). */
export function fromWebsiteRow(r: Record<string, unknown>): Subscription {
  const running = ['trialing', 'active', 'past_due'].includes(r.status as string);
  const ending = running && r.cancel_at_period_end === true;
  const end = iso(r.current_period_end);
  const trial = r.status === 'trialing';
  return {
    app: String(r.item_slug ?? ''),
    plan: [text(r.item_name), text(r.plan)].filter(Boolean).join(' · ') || 'Subscription',
    detail: text(r.ref),
    status: ending ? 'ending' : STATUSES.includes(r.status as string) ? r.status as string : 'expired',
    amountCents: r.amount == null ? null : cents(Number(r.amount) * 100),
    currency: 'ZAR',
    interval: ['month', 'year'].includes(r.billing as string) ? r.billing as string : null,
    trialEndsAt: trial ? end : null,
    currentPeriodEnd: end,
    nextPaymentAt: null,
    autoRenew: running && !ending && !trial,
    accessUntil: running ? end : null,
    payments: [],
  };
}
