// How people get each app, and what its page and card say about it.
//
// Every app takes payment INSIDE the app. Nothing is sold through this website: there is no website checkout.
// A product that isn't listed here shows as "Coming soon", with a button to ask us about it.
// When an app is ready, add it here (and its logo in data/logos.ts).
//
// These values win over the Supabase catalogue row, so the website can't show a buying route the app doesn't have.

export type AppAccess =
  /** Has its own page with a download button (products/<slug>.astro). */
  | { status: 'download'; priceLabel?: string }
  /** Free browser game. */
  | { status: 'play'; url: string; label: string; note: string; priceLabel?: string }
  /** Web app hosted elsewhere; sign-up and billing happen there. */
  | { status: 'open'; url: string; label: string; note: string; priceLabel?: string }
  /** Ready, but customers start by contacting us (no public sign-up address yet). Has its own page. */
  | { status: 'enquire'; priceLabel?: string }
  | { status: 'coming-soon'; priceLabel?: string };

export const APP_ACCESS: Record<string, AppAccess> = {
  safespace: { status: 'download' },
  echolock: {
    status: 'play',
    url: 'https://zephyr-3d-alpha.vercel.app/play/echolock/',
    label: 'Play free',
    note: 'Free to play in your browser on desktop, tablet or phone. Play the story, Daily Paradox and Time Attack; progress and scores stay in this browser.',
    priceLabel: 'Free to play',
  },
  patrolmate: {
    status: 'open',
    url: 'https://app.patrolmate.co',
    label: 'Start free trial',
    note: 'The whole firm gets a 30-day free trial across all sites. After the trial, the firm owner subscribes inside PatrolMate SA; payment is handled securely through PayFast.',
    priceLabel: 'R249 per site per month · 30-day free trial',
  },
};

// DocuFlow: customers start with a demo request. Page: products/docuflow.astro.
// Once the app is hosted, change this to status 'open' with its address and add the sign-up button to that page.
APP_ACCESS.docuflow = { status: 'enquire', priceLabel: 'Plans from R399/month · 14-day free trial' };

export const appAccess = (slug: string): AppAccess => APP_ACCESS[slug] ?? { status: 'coming-soon' };
export const isComingSoon = (slug: string) => appAccess(slug).status === 'coming-soon';
