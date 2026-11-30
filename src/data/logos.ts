// Official app logos, keyed by product slug. Files live in public/images/products/.
// A logo listed here is shown instead of the generic gradient icon on product cards,
// product pages, search and related-products lists.
//
// To add a logo: save a square image (512 × 512, PNG or WebP) as public/images/products/<slug>.webp
// and add a line below. Products without a logo keep their built-in icon.
export const PRODUCT_LOGOS: Record<string, string> = {
  safespace: '/images/products/safespace.webp',
  patrolmate: '/images/products/patrolmate.webp',
};
