// Catalogue data layer. At build time, reads published products/services from Supabase (REST, public key + RLS).
// If Supabase isn't configured, falls back to src/data/catalog.seed.json so the site always builds locally.
// If Supabase IS configured but the request fails, the build fails, so a broken fetch never publishes an empty site
// (the previous deploy stays live).
import seed from '../data/catalog.seed.json';
import { SAFESPACE } from '../data/safespace';
import { DOCUFLOW } from '../data/docuflow';
import { PRODUCT_LOGOS } from '../data/logos';
import { appAccess, type AppAccess } from '../data/apps';

export type Kind = 'product' | 'service';
export type Accent = 'gold' | 'amber' | 'violet';

export interface CatalogItem {
  kind: Kind;
  slug: string;
  name: string;
  tagline: string | null;
  description: string | null;
  features: string[];
  price_label: string | null;
  category: string | null;
  icon: string | null;
  image_url: string | null;
  accent: Accent;
  cta_label: string | null;
  cta_url: string | null;
  featured: boolean;
  sort_order: number;
  access?: AppAccess;
}

const COLUMNS = 'kind,slug,name,tagline,description,features,price_label,category,icon,image_url,accent,cta_label,cta_url,featured,sort_order,access_type,download_path,access_note';
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const env = (k: string): string | undefined => (import.meta.env as Record<string, string | undefined>)[k] ?? process.env[k];

async function fetchFromSupabase(baseUrl: string, key: string): Promise<unknown[]> {
  const url = new URL('/rest/v1/catalog_items', baseUrl);
  url.searchParams.set('select', COLUMNS);
  url.searchParams.set('published', 'eq.true');
  url.searchParams.set('order', 'sort_order.asc,name.asc');
  // `apikey` alone works for both legacy anon JWT keys and new publishable keys.
  const res = await fetch(url, { headers: { apikey: key, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`[catalog] Supabase request failed: ${res.status} ${res.statusText} — ${await res.text()}`);
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error('[catalog] Supabase returned an unexpected response');
  return data;
}

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);

function normalize(raw: any): CatalogItem | null {
  const slug = str(raw?.slug)?.toLowerCase() ?? '';
  const name = str(raw?.name);
  if (!name || !SLUG.test(slug) || (raw.kind !== 'product' && raw.kind !== 'service')) {
    console.warn(`[catalog] skipping invalid item: ${JSON.stringify({ kind: raw?.kind, slug: raw?.slug, name: raw?.name })}`);
    return null;
  }
  const url = str(raw.cta_url);
  const img = str(raw.image_url);
  let access: AppAccess = { status: 'coming-soon' };
  if (raw.kind === 'product') {
    const type = raw.access_type ?? 'coming-soon';
    if (type === 'download') {
      const path = str(raw.download_path);
      if (!path || !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(path)) throw new Error(`[catalog] ${slug}: invalid download_path`);
      access = { status: 'download', path };
    } else if (type === 'play' || type === 'open') {
      if (!url || !/^https?:\/\//.test(url)) throw new Error(`[catalog] ${slug}: ${type} requires an HTTP(S) cta_url`);
      access = { status: type, url, label: str(raw.cta_label) ?? (type === 'play' ? 'Play' : 'Open app'), note: str(raw.access_note) ?? '' };
    } else if (type === 'enquire') {
      access = { status: 'enquire' };
    } else if (type !== 'coming-soon') {
      throw new Error(`[catalog] ${slug}: invalid access_type`);
    }
  }
  return {
    kind: raw.kind,
    slug,
    name,
    tagline: str(raw.tagline),
    description: str(raw.description),
    features: Array.isArray(raw.features) ? raw.features.map(str).filter(Boolean) : [],
    price_label: str(raw.price_label),
    category: str(raw.category),
    icon: str(raw.icon),
    image_url: img && /^https:\/\//.test(img) ? img : null,
    accent: (['gold', 'amber', 'violet'].includes(raw.accent) ? raw.accent : 'gold') as Accent,
    cta_label: str(raw.cta_label),
    // Only allow http(s) links (no javascript: etc.).
    cta_url: url && /^https?:\/\//.test(url) ? url : null,
    featured: !!raw.featured,
    sort_order: Number.isFinite(Number(raw.sort_order)) ? Number(raw.sort_order) : 100,
    access,
  };
}

/**
 * SafeSpace is downloaded from its product page and paid for inside the app.
 * Its wording, price and button always come from data/safespace.ts, whatever the Supabase row says,
 * so the site can't contradict the app. Layout fields (icon, accent, order, featured) still come from the row.
 */
function withSafeSpaceFacts(i: CatalogItem): CatalogItem {
  return {
    ...i,
    name: SAFESPACE.name,
    tagline: SAFESPACE.tagline,
    description: SAFESPACE.description,
    features: [...SAFESPACE.cardFeatures],
    price_label: SAFESPACE.priceLabel,
    category: i.category ?? 'App',
    cta_label: 'Download SafeSpace',
    cta_url: null,
  };
}

/**
 * Apps are never sold on this website: how each one is reached (download, play, open, coming soon) and any price
 * wording come from data/apps.ts, whatever the Supabase row says.
 */
function withAppAccess(i: CatalogItem): CatalogItem {
  const a = appAccess(i);
  return { ...i, price_label: a.priceLabel ?? i.price_label, cta_url: null, cta_label: a.status === 'download' ? i.cta_label : null };
}

/** DocuFlow's wording comes from data/docuflow.ts, whatever the Supabase row says (same rule as SafeSpace). */
function withDocuFlowFacts(i: CatalogItem): CatalogItem {
  return {
    ...i,
    name: DOCUFLOW.name,
    tagline: DOCUFLOW.tagline,
    description: DOCUFLOW.description,
    features: [...DOCUFLOW.cardFeatures],
    price_label: DOCUFLOW.priceLabel,
    category: i.category ?? 'Business Software',
    cta_label: null,
    cta_url: null,
  };
}

let cache: Promise<CatalogItem[]> | undefined;

/** All published items, sorted. Fetched once per build and shared by every page. */
export function getCatalog(): Promise<CatalogItem[]> {
  cache ??= (async () => {
    const url = env('SUPABASE_URL');
    const key = env('SUPABASE_PUBLISHABLE_KEY') ?? env('SUPABASE_ANON_KEY');
    let rows: unknown[];
    if (url && key) {
      rows = await fetchFromSupabase(url, key);
      console.log(`[catalog] ${rows.length} published items loaded from Supabase`);
    } else {
      console.warn('[catalog] SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY not set — using src/data/catalog.seed.json');
      rows = seed;
    }
    const seen = new Set<string>();
    return rows
      .map(normalize)
      .map((i) => (i && i.kind === 'product' ? withAppAccess(i) : i))
      .map((i) => (i && i.kind === 'product' && i.slug === SAFESPACE.slug ? withSafeSpaceFacts(i) : i))
      .map((i) => (i && i.kind === 'product' && i.slug === DOCUFLOW.slug ? withDocuFlowFacts(i) : i))
      // Official app logos (data/logos.ts) replace the generic icon.
      .map((i) => (i && i.kind === 'product' && PRODUCT_LOGOS[i.slug] ? { ...i, image_url: PRODUCT_LOGOS[i.slug] } : i))
      .filter((i): i is CatalogItem => {
        if (!i) return false;
        const k = `${i.kind}/${i.slug}`;
        if (seen.has(k)) { console.warn(`[catalog] duplicate ${k} skipped`); return false; }
        seen.add(k);
        return true;
      })
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  })();
  return cache;
}

export const getProducts = async () => (await getCatalog()).filter((i) => i.kind === 'product');
export const getServices = async () => (await getCatalog()).filter((i) => i.kind === 'service');

export const itemHref = (i: Pick<CatalogItem, 'kind' | 'slug'>) => `/${i.kind === 'product' ? 'products' : 'services'}/${i.slug}/`;

/** Group items by category, keeping catalogue order. Items without a category go under `fallback`. */
export function byCategory(items: CatalogItem[], fallback = 'Other'): [string, CatalogItem[]][] {
  const m = new Map<string, CatalogItem[]>();
  for (const i of items) {
    const c = i.category ?? fallback;
    if (!m.has(c)) m.set(c, []);
    m.get(c)!.push(i);
  }
  return [...m];
}

/** Up to `n` other items of the same kind: same category first, then the rest in catalogue order. */
export function relatedTo(item: CatalogItem, items: CatalogItem[], n = 3): CatalogItem[] {
  const others = items.filter((i) => i.kind === item.kind && i.slug !== item.slug);
  const same = others.filter((i) => item.category && i.category === item.category);
  return [...same, ...others.filter((i) => !same.includes(i))].slice(0, n);
}

/** Split a description into paragraphs on blank lines. */
export const paragraphs = (text: string | null) => (text ?? '').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
