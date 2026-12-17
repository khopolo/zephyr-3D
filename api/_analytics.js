// Pure helpers for the analytics collector (api/v.js). No I/O, so they can be unit-tested
// (npm run test:analytics). The leading underscore keeps Vercel from serving this file as a function.

export const SITES = ['zephyrconsulting.co.za', 'www.zephyrconsulting.co.za'];
export const EVENTS = ['contact_submit', 'app_download'];
export const MAX_BODY = 2048;

// Crawlers, monitors, link previewers, headless browsers and AI agents. Most never run the beacon,
// but some do, so filter them here too.
const BOT = /bot|crawl|spider|slurp|scrape|fetch|preview|monitor|uptime|lighthouse|pagespeed|headless|phantom|puppeteer|playwright|selenium|curl|wget|python|httpx|axios|node-fetch|go-http|java\/|okhttp|facebookexternalhit|whatsapp|telegram|discord|slack|embedly|gptbot|chatgpt|claude|anthropic|perplexity|bytespider|ccbot|cohere|amazonbot|applebot|yandex|baidu|duckduckbot|semrush|ahrefs|mj12|dotbot|petal/i;
export const isBot = (ua) => !ua || ua.length < 20 || BOT.test(ua);

const SEARCH = /(^|\.)(google|bing|duckduckgo|yahoo|ecosia|brave|yandex|baidu|startpage|qwant)\./;
const SOCIAL = /(^|\.)(linkedin|lnkd|tiktok|facebook|fb|instagram|twitter|x|t|youtube|youtu|reddit|pinterest|whatsapp|threads)\.(com|co|me|net|in)$/;
const EMAIL = /(^|\.)(mail\.google|outlook\.live|mail\.yahoo|outlook\.office)\./;

export function sourceGroup(refHost, utm) {
  if (utm.utm_source || utm.utm_campaign) return 'campaign';
  if (!refHost) return 'direct';
  if (EMAIL.test(refHost)) return 'email'; // before search: mail.google.com is not Google search
  if (SEARCH.test(refHost)) return 'search';
  if (SOCIAL.test(refHost)) return 'social';
  return 'referral';
}

export function browserFamily(ua) {
  if (/Edg\//.test(ua)) return 'Edge';
  if (/OPR\/|Opera/.test(ua)) return 'Opera';
  if (/SamsungBrowser/.test(ua)) return 'Samsung Internet';
  if (/Firefox\/|FxiOS/.test(ua)) return 'Firefox';
  if (/Chrome\/|CriOS/.test(ua)) return 'Chrome';
  if (/Safari\//.test(ua)) return 'Safari';
  return 'Other';
}

export function osFamily(ua) {
  if (/Android/.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/.test(ua)) return 'iOS';
  if (/Windows/.test(ua)) return 'Windows';
  if (/Mac OS X|Macintosh/.test(ua)) return 'macOS';
  if (/CrOS/.test(ua)) return 'ChromeOS';
  if (/Linux/.test(ua)) return 'Linux';
  return 'Other';
}

export function deviceClass(width, ua) {
  if (/iPad|Tablet/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))) return 'tablet';
  if (/Mobi|iPhone|Android/.test(ua)) return 'mobile';
  const w = Number(width);
  if (Number.isFinite(w) && w > 0) return w < 768 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop';
  return 'desktop';
}

const clip = (v, n) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
const PATH = /^\/[A-Za-z0-9\-._~/%]*$/;

/** Path only: no query string or fragment, which could hold an email address or a token. */
export function cleanPath(p) {
  if (typeof p !== 'string') return null;
  const path = p.split(/[?#]/)[0].slice(0, 300);
  return PATH.test(path) ? path : null;
}

/** Referrer origin and path, dropped entirely when it is our own site (internal navigation). */
export function cleanReferrer(r) {
  if (typeof r !== 'string' || !r) return { host: null, path: null };
  try {
    const u = new URL(r);
    if (!/^https?:$/.test(u.protocol)) return { host: null, path: null };
    const host = u.hostname.toLowerCase().replace(/^www\./, '').slice(0, 255);
    if (SITES.some((s) => s.replace(/^www\./, '') === host)) return { host: null, path: null };
    return { host, path: cleanPath(u.pathname) };
  } catch { return { host: null, path: null }; }
}

/** Geography from Vercel's edge headers. Vercel sets them itself, so a visitor cannot fake them. */
export function geo(headers) {
  const country = (headers.get('x-vercel-ip-country') || '').toUpperCase();
  const region = (headers.get('x-vercel-ip-country-region') || '').toUpperCase();
  let city = headers.get('x-vercel-ip-city') || '';
  try { city = decodeURIComponent(city); } catch { /* keep as sent */ }
  return {
    country: /^[A-Z]{2}$/.test(country) && country !== 'XX' ? country : null,
    region: /^[A-Z0-9]{1,3}$/.test(region) ? region : null,
    city: clip(city, 100),
  };
}

/**
 * Turns a beacon request into the payload for analytics_ingest(), or returns { skip: reason }.
 * body: parsed JSON from the browser. headers: a Headers object.
 */
export function buildHit(body, headers) {
  const ua = headers.get('user-agent') || '';
  if (isBot(ua)) return { skip: 'bot' };
  if (headers.get('sec-gpc') === '1' || headers.get('dnt') === '1') return { skip: 'opt-out' };

  const site = (headers.get('host') || '').toLowerCase().split(':')[0];
  if (!SITES.includes(site)) return { skip: 'host' };
  if (!body || typeof body !== 'object') return { skip: 'body' };

  const path = cleanPath(body.p);
  if (!path) return { skip: 'path' };
  const ip = (headers.get('x-forwarded-for') || '').split(',')[0].trim();
  const g = geo(headers);
  const base = { site: 'zephyrconsulting.co.za', path, country: g.country, region: g.region, ip, ua };

  if (body.e !== undefined) {
    if (!EVENTS.includes(body.e)) return { skip: 'event' };
    return { hit: { kind: 'event', name: body.e, ...base } };
  }

  const ref = cleanReferrer(body.r);
  const u = body.u && typeof body.u === 'object' ? body.u : {};
  const utm = { utm_source: clip(u.source, 100), utm_medium: clip(u.medium, 100), utm_campaign: clip(u.campaign, 100) };
  return {
    hit: {
      kind: 'pageview', ...base, city: g.city,
      referrer_host: ref.host, referrer_path: ref.path,
      source_group: sourceGroup(ref.host, utm), ...utm,
      device_class: deviceClass(body.w, ua), browser_family: browserFamily(ua), os_family: osFamily(ua),
    },
  };
}
