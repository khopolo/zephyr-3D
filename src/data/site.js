// Single source of truth for products, services and features.
// Used at build time (Astro) and in the browser (modals + search).

export const products = [
  { id: 'safespace', n: 'SafeSpace', t: 'One press. Five seconds. Help on the way.', c: ['#5fd0ff', '#1e7bff'],
    ic: '<path d="M27 6l17 6v12c0 12-8 20-17 24-9-4-17-12-17-24V12z"/><path d="M27 17l3 7h7l-6 4 2 7-6-4-6 4 2-7-6-4h7z" fill="#fff" stroke="none"/>',
    d: 'A personal safety app built for South Africa. Trigger an alert in seconds and your trusted contacts get your location straight away.',
    f: ['One-tap emergency alert', 'Scheduled safety check-ins', 'Live location sharing with trusted contacts'] },
  { id: 'shiftmate', n: 'ShiftMate SA', t: 'Track. Calculate. Know your pay.', c: ['#5fd0ff', '#1e7bff'],
    ic: '<rect x="8" y="10" width="32" height="30" rx="4"/><path d="M8 18h32M16 6v8M32 6v8"/><circle cx="38" cy="38" r="9" fill="#06122e"/><path d="M38 33v5l3 2"/>',
    d: 'Shift tracking for South African workers. Log your hours and see estimated earnings, including overtime and public holidays.',
    f: ['Fast shift logging', 'Estimated earnings in ZAR', 'Pro: R39.99/month or R299.99/year'] },
  { id: 'docuflow', n: 'DocuFlow AI', t: 'Work smarter with AI-powered documents.', c: ['#5fd0ff', '#1e7bff'],
    ic: '<path d="M12 6h20l10 10v30H12z"/><path d="M32 6v10h10M18 24h16M18 31h12"/><circle cx="38" cy="40" r="8" fill="#06122e"/><path d="M35 43l3-7 3 7M36 41h4"/>',
    d: 'Draft, summarise and organise business documents with AI assistance.',
    f: ['Smart templates', 'Summaries in seconds', 'Export to PDF and Word'] },
  { id: 'cvforge', n: 'CVForge', t: 'Create standout CVs with ease.', c: ['#c39bff', '#7b3cff'],
    ic: '<path d="M12 6h20l10 10v30H12z"/><path d="M32 6v10h10"/><text x="27" y="36" font-size="13" font-weight="800" text-anchor="middle" fill="#fff" stroke="none" font-family="Exo 2">CV</text>',
    d: 'Modern, level-based CV templates. Edit your details any time and download a polished PDF.',
    f: ['Templates for every career stage', 'Fully editable information', 'R15 once-off to save and download your PDF'] },
  { id: 'echolock', n: 'ECHOLOCK', t: 'Play. Solve. Escape.', c: ['#5fd0ff', '#1e7bff'],
    ic: '<path d="M14 18h26a8 8 0 0 1 8 8l-2 12a5 5 0 0 1-9 2l-3-5H20l-3 5a5 5 0 0 1-9-2L6 26a8 8 0 0 1 8-8z"/><path d="M16 25v8M12 29h8"/><circle cx="35" cy="27" r="2" fill="#fff"/><circle cx="39" cy="31" r="2" fill="#fff"/>',
    d: 'Two timelines. One escape. A sci-fi puzzle game where your actions in one timeline unlock the other.',
    f: ['Dual-timeline puzzle mechanics', 'Plays in your browser', 'More games coming from Zephyr Game Studio'] },
  { id: 'fieldnotes', n: 'Fieldnotes', t: 'Capture. Organise. Remember.', c: ['#ffd27a', '#f5a623'],
    ic: '<rect x="12" y="8" width="28" height="38" rx="3"/><path d="M18 18h16M18 25h16M18 32h10"/><path d="M40 12v30" stroke-width="5"/>',
    d: 'Quick notes that stay organised — capture ideas on the go and find them when you need them.',
    f: ['Fast capture', 'Tags and folders', 'Search everything'] },
];

export const services = ['IT Consulting', 'Custom Development', 'Business Software', 'Workflow Automation', 'Digital Transformation', 'Ongoing Support'];

export const features = [
  ['Cutting-Edge Technology', 'Modern solutions for modern business.', '<path d="M19 3L7 19h8l-2 12 12-16h-8z" fill="currentColor" stroke="none"/>'],
  ['Secure &amp; Reliable', 'Your data and business, our priority.', '<path d="M17 3l11 4v8c0 8-5 13-11 16C11 28 6 23 6 15V7z"/><path d="M12 16l4 4 6-7"/>'],
  ['Dedicated Support', 'Real people, real support.', '<path d="M6 20v-3a11 11 0 0 1 22 0v3"/><rect x="4" y="19" width="6" height="9" rx="2"/><rect x="24" y="19" width="6" height="9" rx="2"/>'],
  ['Scalable Solutions', 'Grow at your own pace.', '<path d="M6 30V22M13 30V17M20 30V12M27 30V6"/>'],
];

/** Gradient-stroked product icon as an SVG string. `suffix` keeps gradient ids unique when one icon renders twice. */
export const productIcon = (p, suffix = '') =>
  `<svg viewBox="0 0 54 54" fill="none" stroke="url(#g-${p.id}${suffix})" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><defs><linearGradient id="g-${p.id}${suffix}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.c[0]}"/><stop offset="1" stop-color="${p.c[1]}"/></linearGradient></defs>${p.ic}</svg>`;
