// Built-in icon set for catalogue items. In Supabase, put one of these keys in the `icon` column.
// Unknown or empty keys fall back to 'spark'. Paths use a 54×54 viewBox and are stroked with the accent gradient.

export const ICONS = {
  // products
  'shield-star': '<path d="M27 6l17 6v12c0 12-8 20-17 24-9-4-17-12-17-24V12z"/><path d="M27 17l3 7h7l-6 4 2 7-6-4-6 4 2-7-6-4h7z" fill="#fff" stroke="none"/>',
  'calendar-clock': '<rect x="8" y="10" width="32" height="30" rx="4"/><path d="M8 18h32M16 6v8M32 6v8"/><circle cx="38" cy="38" r="9" fill="#15110b"/><path d="M38 33v5l3 2"/>',
  'doc-ai': '<path d="M12 6h20l10 10v30H12z"/><path d="M32 6v10h10M18 24h16M18 31h12"/><circle cx="38" cy="40" r="8" fill="#15110b"/><path d="M35 43l3-7 3 7M36 41h4"/>',
  cv: '<path d="M12 6h20l10 10v30H12z"/><path d="M32 6v10h10"/><text x="27" y="36" font-size="13" font-weight="800" text-anchor="middle" fill="#fff" stroke="none" font-family="Inter, sans-serif">CV</text>',
  gamepad: '<path d="M14 18h26a8 8 0 0 1 8 8l-2 12a5 5 0 0 1-9 2l-3-5H20l-3 5a5 5 0 0 1-9-2L6 26a8 8 0 0 1 8-8z"/><path d="M16 25v8M12 29h8"/><circle cx="35" cy="27" r="2" fill="#fff"/><circle cx="39" cy="31" r="2" fill="#fff"/>',
  notes: '<rect x="12" y="8" width="28" height="38" rx="3"/><path d="M18 18h16M18 25h16M18 32h10"/><path d="M40 12v30" stroke-width="5"/>',
  // services
  consulting: '<path d="M8 12h38v22H24l-10 8v-8H8z"/><path d="M18 23l5 5 10-10"/>',
  website: '<circle cx="27" cy="27" r="20"/><path d="M7 27h40M27 7c7 6 10 12 10 20s-3 14-10 20c-7-6-10-12-10-20S20 13 27 7z"/>',
  code: '<path d="M20 16L8 27l12 11M34 16l12 11-12 11M30 12l-6 30"/>',
  software: '<rect x="6" y="9" width="42" height="34" rx="4"/><path d="M6 18h42M12 13.5h2M17 13.5h2M14 27h12M14 33h20"/>',
  automation: '<circle cx="15" cy="15" r="6"/><circle cx="39" cy="39" r="6"/><path d="M21 15h10a8 8 0 0 1 8 8v10M33 39H23a8 8 0 0 1-8-8V21"/>',
  transform: '<path d="M8 20h32l-7-7M46 34H14l7 7"/>',
  support: '<path d="M10 30v-4a17 17 0 0 1 34 0v4"/><rect x="7" y="28" width="9" height="13" rx="3"/><rect x="38" y="28" width="9" height="13" rx="3"/><path d="M42 41c0 5-6 7-13 7"/>',
  // generic
  spark: '<path d="M27 6l5 15 15 6-15 6-5 15-5-15-15-6 15-6z"/>',
};

export const ACCENTS = {
  gold: ['#f7d77a', '#e0a91b'],
  amber: ['#ffd27a', '#f5a623'],
  violet: ['#c39bff', '#7b3cff'],
};

/** Gradient-stroked icon SVG string. `uid` keeps gradient ids unique when an icon appears more than once per page. */
export function iconSvg(key, accent = 'gold', uid = key) {
  const [a, b] = ACCENTS[accent] || ACCENTS.gold;
  const paths = ICONS[key] || ICONS.spark;
  const id = `ig-${uid}`;
  return `<svg viewBox="0 0 54 54" fill="none" stroke="url(#${id})" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>${paths}</svg>`;
}
