// DocuFlow AI: the single source of truth for everything the website says about DocuFlow.
//
// DocuFlow is a document-processing service for South African businesses (repo khopolo/fictional-meme).
// Customers start by asking for a demo. The app has no public address yet, so there is no sign-up button;
// add one (and set status 'open' in data/apps.ts) once it is hosted.
//
// Every claim here must match the app. Plans and allowances mirror PLANS / TRIAL_LIMITS in the app's
// server/billing.js. AI features are not switched on yet, so they are listed as coming, never as available.
// The catalogue row in Supabase is overridden by these values (see lib/catalog.ts).

import { demoEmail } from './apps';

export const DOCUFLOW = {
  slug: 'docuflow',
  name: 'DocuFlow AI',
  tagline: 'From piles of paperwork to checked data and finished documents.',
  description:
    'DocuFlow reads your business documents (PDFs, Word files, spreadsheets, scans and photos), pulls out the details that matter, checks them, and turns your data into hundreds of finished PDF or Word documents in one go. It flags risky contract clauses, tracks when compliance certificates expire, and keeps a tamper-evident record of every action. Built in South Africa for teams that can’t afford mistakes: when DocuFlow isn’t sure, it tells you instead of guessing.',
  cardFeatures: [
    'Reads PDFs, scans, Word and Excel',
    'Bulk PDF and Word documents from your templates',
    'Contract Guard flags risky clauses',
  ],
  priceLabel: 'Plans from R399/month · 14-day free trial',
  trialDays: 14,
} as const;

export const DOCUFLOW_FEATURE_GROUPS: { title: string; items: { title: string; text: string }[] }[] = [
  {
    title: 'Read and check',
    items: [
      { title: 'Any document in', text: 'PDF, Word, Excel, CSV, text, and scanned pages or phone photos, read with built-in text recognition in English or Afrikaans.' },
      { title: 'Details pulled out for you', text: 'Names, ID numbers, amounts, dates, invoice line items and more, each shown with the exact place in the document it came from.' },
      { title: 'South African checks', text: 'ID numbers, VAT and company registration numbers, dates and totals are checked; anything doubtful is flagged for a person to confirm.' },
      { title: 'Find anything', text: 'Search the full text of every document in your workspace, and keep every version of a document with its history.' },
    ],
  },
  {
    title: 'Create documents in bulk',
    items: [
      { title: 'Your design, or ours', text: 'Use your own PDF or Word document as the template, or start from ready-made certificates, letters and receipts. Place fields by dragging them on the page.' },
      { title: 'Hundreds in one go', text: 'Merge a spreadsheet into your template and get up to 1,000 personalised PDF or editable Word documents per batch, with a summary of every record.' },
      { title: 'Nothing half-done', text: 'Amounts and dates are formatted strictly. A record with a missing or unclear value is listed with the reason instead of being printed wrong.' },
      { title: 'Signatures with permission', text: 'Add your signature to a batch only after explicitly authorising it; the authorisation is recorded with its date.' },
    ],
  },
  {
    title: 'Protect your business',
    items: [
      { title: 'Contract Guard', text: 'Highlights one-sided, unusual or tricky clauses in contracts and quotes them, so you know what to question before you sign. A helper, not legal advice.' },
      { title: 'Compliance register', text: 'Know when your B-BBEE, tax clearance, CSD and CIPC documents expire, check a tender’s closing date, and get reminders 30 and 7 days ahead.' },
      { title: 'Compare documents', text: 'See exactly what changed between two versions of a document or contract.' },
      { title: 'Tamper-evident audit log', text: 'Every action is recorded with who, what and when, chained so that any change to an old entry is detected.' },
    ],
  },
  {
    title: 'For teams and systems',
    items: [
      { title: 'Team workspaces', text: 'Invite colleagues as owners, admins, members or viewers. Signatures always stay personal.' },
      { title: 'API and webhooks', text: 'Connect your own systems: upload documents, read results and start batches, and get signed notifications when work finishes.' },
      { title: 'Your data, your control', text: 'Export everything, or delete your account and all its data, at any time (POPIA).' },
      { title: 'AI assistant (coming)', text: 'AI extraction and an assistant are being prepared. Everything above works without AI.' },
    ],
  },
];

// Mirrors the app (server/billing.js PLANS and TRIAL_LIMITS). Update both together.
export const DOCUFLOW_PLANS = [
  {
    name: 'Starter', price: 'R399',
    allowances: '300 documents · 2,000 generated · 100 high-accuracy OCR pages per month',
    includes: ['Read, extract and check documents', 'Bulk PDF and Word generation', 'Signatures on generated documents', 'Contract Guard and compliance register'],
  },
  {
    name: 'Pro', price: 'R899',
    allowances: '1,500 documents · 10,000 generated · 500 high-accuracy OCR pages per month',
    includes: ['Everything in Starter', 'Business automation tools', 'Tender assistant', 'AI features when they launch'],
  },
  {
    name: 'Business', price: 'R1,999', highlight: true,
    allowances: '5,000 documents · 50,000 generated · 2,000 high-accuracy OCR pages per month',
    includes: ['Everything in Pro', 'Team workspaces with roles', 'Public API and webhooks'],
  },
] as const;

export const DOCUFLOW_FAQ: { q: string; a: string }[] = [
  { q: 'How do I get started?', a: `<a href="${demoEmail('DocuFlow AI')}">Request a demo</a>. We’ll show you DocuFlow, talk through what your team needs and agree the next steps with you. There is no online sign-up on this website.` },
  { q: 'Is there a free trial?', a: 'Yes. After your demo, new accounts get a 14-day free trial with Business features. No payment details are needed for the trial.' },
  { q: 'Where is my data kept, and who can see it?', a: 'Each workspace is private to its members, with access enforced on the server. Documents are only sent to an outside text-recognition service if you choose high-accuracy OCR for an upload. You can export or delete everything at any time.' },
  { q: 'Is Contract Guard legal advice?', a: 'No. It points out clauses that often need attention and quotes them, so you can ask the right questions. For important contracts, speak to a qualified legal adviser.' },
  { q: 'Do signatures in DocuFlow count as electronic signatures?', a: 'They are images of your signature placed on documents, each batch authorised by you. They are not advanced electronic signatures; where the law requires one, use a service that provides it.' },
];
