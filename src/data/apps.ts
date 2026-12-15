// How people get each app, and what its page and card say about it.
//
// Every app takes payment INSIDE the app. Nothing is sold through this website: there is no website checkout.
// Existing product-specific settings take precedence; new products use their Supabase catalogue settings.

export type AppAccess =
  /** Private Storage object available to signed-in customers. */
  | { status: 'download'; path: string; priceLabel?: string }
  /** Free browser game. */
  | { status: 'play'; url: string; label: string; note: string; priceLabel?: string }
  /** Web app hosted elsewhere; sign-up and billing happen there. */
  | { status: 'open'; url: string; label: string; note: string; priceLabel?: string }
  /** Ready, but customers start by contacting us (no public sign-up address yet). Has its own page. */
  | { status: 'enquire'; priceLabel?: string }
  | { status: 'coming-soon'; priceLabel?: string };

export const APP_ACCESS: Record<string, AppAccess> = {
  safespace: { status: 'download', path: 'SafeSpace.apk' },
  echolock: {
    status: 'play',
    url: 'https://zephyr-3d-alpha.vercel.app/play/echolock/',
    label: 'Play free',
    note: 'Free to play in your browser on desktop, tablet or phone. Play the story, Daily Paradox and Time Attack; progress and scores stay in this browser.',
    priceLabel: 'Free to play',
  },
  patrolmate: {
    status: 'open',
    url: 'https://patrolmate.zephyrconsulting.co.za',
    label: 'Start free trial',
    note: 'The whole firm gets a 30-day free trial across all sites. After the trial, the firm owner subscribes inside PatrolMate SA; payment is handled securely through PayFast.',
    priceLabel: 'R249 per site per month · 30-day free trial',
  },
};

// DocuFlow: customers start with a demo request. Page: products/docuflow.astro.
// Once the app is hosted, change this to status 'open' with its address and add the sign-up button to that page.
APP_ACCESS.docuflow = { status: 'enquire', priceLabel: 'Plans from R399/month · 14-day free trial' };

export const appAccess = (item: { slug: string; access?: AppAccess }): AppAccess =>
  APP_ACCESS[item.slug] ?? item.access ?? { status: 'coming-soon' };
export const isComingSoon = (item: { slug: string; access?: AppAccess }) => appAccess(item).status === 'coming-soon';
export const demoEmail = (name: string) => `mailto:info@zephyrconsulting.co.za?subject=${encodeURIComponent(`Demo request: ${name}`)}`;
