// Official app logos, keyed by product slug. Files live in public/images/products/.
// A logo listed here is shown instead of the generic gradient icon on product cards,
// product pages, search and related-products lists.
//
// To add a logo: save a square PNG or WebP in public/images/products/ and add its path below.
// Products without a logo keep their built-in icon.
export const PRODUCT_LOGOS: Record<string, string> = {
  safespace: '/images/products/safespace.webp',
  patrolmate: '/images/products/patrolmate-192.webp',
  echolock: '/images/products/echolock-192.webp',
  docuflow: '/images/products/docuflow.svg',
};
