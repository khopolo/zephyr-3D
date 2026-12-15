// The list of pages for search engines. Products and services come from the catalogue, so new ones appear by themselves.
// Left out on purpose: sign-in, account and ticket pages (they're marked noindex).
import type { APIRoute } from 'astro';
import { getCatalog, itemHref } from '../lib/catalog';
import { legalDocs, legalHref } from '../lib/legal';

export const GET: APIRoute = async ({ site }) => {
  const paths = [
    '/', '/services/', '/products/', '/business-solutions/', '/game-studio/', '/about/', '/contact/', '/support/',
    ...(await getCatalog()).map(itemHref),
    '/legal/', ...legalDocs.map((d) => legalHref(d.slug)),
  ];
  const urls = [...new Set(paths)].map((p) => `  <url><loc>${new URL(p, site)}</loc></url>`).join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
