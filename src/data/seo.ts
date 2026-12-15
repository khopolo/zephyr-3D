// Search-engine wording, and the extra reading on each service page. Keyed by catalogue slug.
// A new service or product without an entry here still works: its title and description come from the catalogue.
// Keep titles under about 60 characters and descriptions under about 160. No prices: services are quoted.
import type { CatalogItem } from '../lib/catalog';

export interface PageSeo {
  title: string;
  description: string;
  /** Page heading, when it should say more than the catalogue name. */
  h1?: string;
  more?: { heading: string; text: string[]; work?: { intro: string; links: { label: string; href: string; note: string }[] }; faq: { q: string; a: string }[] };
}

const BRAND = 'Zephyr Consulting';

export const SERVICE_SEO: Record<string, PageSeo> = {
  'website-development': {
    title: 'Web Design South Africa | Websites by Zephyr Consulting',
    description: 'Web design and development for businesses across South Africa: company websites, landing pages, redesigns, hosting setup and maintenance. Request a quotation.',
    h1: 'Web Design & Development',
    more: {
      heading: 'Web design that brings in enquiries',
      text: [
        'Most people look a business up online before they call. Your website should quickly tell them what you do, why they can trust you and how to reach you, on a phone as well as on a computer.',
        'We start with your customers and what you want them to do: call, send an enquiry or ask for a quotation. Then we plan the pages, design and build your website, test it on different screen sizes and help you put the site live.',
        'Already have a website? We can modernise it and keep the wording and pages that still work for you.',
      ],
      work: {
        intro: 'You can judge our work for yourself. We designed and built this website, and these are our own products:',
        links: [
          { label: 'SafeSpace', href: '/products/safespace/', note: 'a personal safety app for Android' },
          { label: 'DocuFlow AI', href: '/products/docuflow/', note: 'document software that runs in the browser' },
          { label: 'ECHOLOCK', href: '/products/echolock/', note: 'a puzzle game you can play online' },
        ],
      },
      faq: [
        { q: 'Do you design websites for businesses anywhere in South Africa?', a: 'Yes. Most of our work is done remotely, so we can design and build your website wherever you are in the country. We’re based in Johannesburg and can meet by appointment, in person there or online.' },
        { q: 'What’s the difference between web design and web development?', a: 'Web design is how a website looks and how easy it is to use. Web development is the work that makes it run. We do both, so you deal with one team.' },
        { q: 'What do you need from me to start?', a: 'A short description of your business, your logo if you have one, and examples of websites you like. If you don’t have wording or pictures yet, tell us, and we’ll include what you need in the quotation.' },
        { q: 'How long does a website take?', a: 'It depends on the number of pages and how quickly the wording and pictures are ready. We confirm the timeline in writing before work starts.' },
        { q: 'Can you help with a domain name, hosting and email?', a: 'Yes. We help you set them up. Domain and hosting fees are quoted separately unless your quotation says they’re included.' },
        { q: 'Will you look after the website once it’s live?', a: 'Yes, if you’d like us to. Maintenance and updates can be done once-off or through a monthly support agreement.' },
      ],
    },
  },
  'it-consulting': {
    title: 'IT Consulting for South African Businesses | Zephyr Consulting',
    description: 'Independent IT advice in plain language for South African businesses: technology audits, roadmaps, budgeting and help choosing the right tools and vendors.',
    more: {
      heading: 'Know what to fix, what to keep and what to skip',
      text: [
        'Technology decisions are hard to undo. A system that doesn’t fit costs you twice: once when you buy it, and again when your team works around it.',
        'We look at the systems, devices and subscriptions you already have, and talk to the people who use them. You get a clear list of what works, what puts the business at risk and what you’re paying for but not using, with the most valuable changes first.',
        'You decide what happens next. You can use the plan with your own team or suppliers, or ask us to carry it out.',
      ],
      faq: [
        { q: 'Is my business too small for IT consulting?', a: 'No. Small and growing businesses often gain the most, because one good decision early on avoids years of workarounds.' },
        { q: 'Do I have to buy software or services from you afterwards?', a: 'No. The recommendations are yours to use as you like.' },
        { q: 'Can you work with our current IT supplier?', a: 'Yes. We can review quotations, help you compare options and work alongside the suppliers you already use.' },
      ],
    },
  },
  'custom-development': {
    title: 'Custom Software & App Development South Africa | Zephyr',
    description: 'Custom web apps, mobile apps, booking systems, customer portals and integrations, built in South Africa around the way your business works. Request a quotation.',
    more: {
      heading: 'When off-the-shelf software doesn’t fit',
      text: [
        'Custom software makes sense when your team keeps the same information in several places, when a spreadsheet has become too important to fail, or when no product on the market works the way you do.',
        'We agree on the problem first, then design the screens, build in stages and show you working software along the way, so you can correct the direction early. You work directly with the people building it.',
        'We also build and run our own products, including a personal-safety app, document software and a patrol system for security firms, so we know what it takes to keep software working after launch.',
      ],
      faq: [
        { q: 'Should I buy software or have it built?', a: 'If an existing product covers most of what you need, buying it is usually quicker. We’ll tell you when that’s the better choice and can set it up for you.' },
        { q: 'Who owns the software?', a: 'Ownership, licensing and intellectual property are set out in your service agreement, so it’s clear before work starts.' },
        { q: 'Can you connect to the systems we already use?', a: 'Usually, if the other system offers a way to connect, such as an API or a data export. We check this while preparing your quotation.' },
        { q: 'Can you improve software someone else built?', a: 'Yes. We start by reviewing the code and how it runs, then recommend whether to improve it or replace it.' },
      ],
    },
  },
  'ongoing-support': {
    title: 'IT Support for Businesses in South Africa | Zephyr Consulting',
    description: 'Remote IT support for businesses and individuals in South Africa: help desk, troubleshooting, software installation, updates, monitoring and backups.',
    more: {
      heading: 'Someone to call when things break, and before they do',
      text: [
        'A slow computer, a failed update or a missing file can stop a working day. We help you get going again remotely, so you don’t have to wait for a visit.',
        'Regular care prevents many of those problems. With a monthly agreement we keep software up to date, watch for warning signs and check that your backups are running.',
      ],
      faq: [
        { q: 'Do I need a monthly contract?', a: 'No. You can ask for help once-off. A monthly agreement suits businesses that want set support hours and response times.' },
        { q: 'How does remote support work?', a: 'You describe the problem, and we connect to your computer over the internet with your permission while you watch. You can end the session at any time.' },
        { q: 'When are you available?', a: 'Monday to Friday, 08:00 to 17:00 South African time. We reply to every message within one business day, and a monthly agreement sets out your own response times.' },
      ],
    },
  },
  'business-software': {
    title: 'Business Software Setup & Training South Africa | Zephyr',
    description: 'Help choosing, setting up and connecting accounting, CRM and HR software for South African businesses, including data migration and staff training.',
    more: {
      heading: 'Get the value you’re paying for',
      text: [
        'Good software often disappoints for simple reasons: it was never set up for the way you work, the old records weren’t moved across properly, or nobody was shown how to use it.',
        'We help you compare the options against what you need, set up the one you choose, move your existing information and train your team on the tasks they do every day.',
      ],
      faq: [
        { q: 'Which software do you recommend?', a: 'It depends on your size, your budget and what you already use. We recommend what suits you and explain why.' },
        { q: 'Can you move our data from spreadsheets or an old system?', a: 'Yes. We clean it up, do a test move first and check the results with you before you switch over.' },
        { q: 'Are software subscriptions included?', a: 'Licences and subscriptions are quoted separately unless your quotation says they’re included.' },
      ],
    },
  },
  'workflow-automation': {
    title: 'Workflow Automation South Africa | Zephyr Consulting',
    description: 'Automate invoices, reports, reminders, approvals and digital forms. Workflow automation for South African businesses that want less admin and fewer mistakes.',
    more: {
      heading: 'Less copying, chasing and retyping',
      text: [
        'If someone in your business types the same details into two systems, chases approvals by message or builds the same report every Friday, that work can probably run by itself.',
        'We follow one process from start to finish, remove the steps nobody needs and automate the rest. Starting with a single process lets you see the result before you commit to more.',
      ],
      faq: [
        { q: 'What should we automate first?', a: 'Choose something that happens often, follows clear rules and costs time when it goes wrong. Quotation requests, reminders and regular reports are good places to start.' },
        { q: 'Do we have to replace our current systems?', a: 'Not usually. Automation often connects the tools you already have.' },
        { q: 'What happens when something unusual comes up?', a: 'We plan for exceptions, so unusual cases go to a person instead of being processed automatically.' },
      ],
    },
  },
  'digital-transformation': {
    title: 'Digital Transformation for SMEs South Africa | Zephyr',
    description: 'Move from paper and spreadsheets to digital systems step by step. Planning, cloud migration and staff support for small and growing South African businesses.',
    more: {
      heading: 'One manageable step at a time',
      text: [
        'Digital transformation sounds like a big project. For most businesses it’s a series of small ones: digital forms instead of paper, shared files instead of attachments, and one reliable place for customer information.',
        'We put those steps in order, so each one is useful by itself and prepares for the next. Your team gets training and support at every stage, because a new system only works when people use it.',
      ],
      faq: [
        { q: 'Where do we start?', a: 'With a conversation about where time and information get lost today. From there we suggest a first step that’s small enough to finish and useful straight away.' },
        { q: 'Will it disrupt our work?', a: 'We plan changes in stages, and where it makes sense the old and new ways run side by side until your team is comfortable.' },
        { q: 'What about customers’ personal information?', a: 'We plan with the Protection of Personal Information Act (POPIA) in mind, including who can see information and where it’s stored.' },
      ],
    },
  },
};

export const PRODUCT_SEO: Record<string, PageSeo> = {
  patrolmate: {
    title: 'Guard Patrol App for Security Companies | PatrolMate SA',
    description: 'Guard patrol system for South African security firms: QR checkpoint scans with time and GPS, missed-patrol and panic alerts, and daily reports for your clients.',
  },
  shiftmate: {
    title: 'ShiftMate SA: Shift, Overtime and Pay Tracker App',
    description: 'Log your shifts and see your estimated pay in rand, including overtime and public-holiday rates. A work-hours app for South African workers, coming soon.',
  },
  cvforge: {
    title: 'CVForge: CV Builder with Templates | Zephyr Consulting',
    description: 'Create a modern CV from templates for every career stage, edit your details any time and download a polished PDF. From Zephyr in South Africa, coming soon.',
  },
  fieldnotes: {
    title: 'Fieldnotes: Quick Notes App | Zephyr Consulting',
    description: 'Capture ideas on the go, organise them with tags and folders, and search everything. A simple notes app from Zephyr Consulting, coming soon.',
  },
  echolock: {
    title: 'ECHOLOCK: Free Sci-Fi Puzzle Game to Play Online',
    description: 'Play ECHOLOCK free in your browser. Guide one character through two timelines in a sci-fi puzzle game with 20 story levels, daily puzzles and Time Attack.',
  },
};

/** Cut at a word so a description never ends mid-word. */
const clip = (s: string, n = 158) => (s.length <= n ? s : `${s.slice(0, s.lastIndexOf(' ', n - 1)).replace(/[\s,;:–—-]+$/, '')}…`);

export function seoFor(item: CatalogItem): PageSeo {
  const known = (item.kind === 'service' ? SERVICE_SEO : PRODUCT_SEO)[item.slug];
  return known ?? {
    title: `${item.name} | ${BRAND}`,
    description: clip([item.tagline, item.description?.replace(/\s+/g, ' ')].filter(Boolean).join(' ') || `${item.name} from ${BRAND}, South Africa.`),
  };
}
