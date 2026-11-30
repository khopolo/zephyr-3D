# Zephyr 3D — Website Build Plan

**Goal:** turn the single-file "Zephyr Consulting" prototype (`reference/zephyr-consulting-v0.html`, mockup in
`reference/mockup-technology-forward.png`) into the production website for **zephyrconsulting.co.za**. The signature
feature is a real-time **3D hero**: a chrome "Z" floating on a lit pedestal, with holo panels and a night skyline.

---

## 1. What we start from

The v0 prototype settled the layout and content. The brand was **rebranded to gold on 2026-11-28**, after the official
logo (`src/assets/zephyr-logo.png`: a golden wasp among ants, *"A gentle breeze of Wealth"*):

| Area | Current brand |
|---|---|
| Voice | Confident South African tech studio with a premium, crafted feel. Tagline: *"A gentle breeze of Wealth"* |
| Colour | Warm black `#0b0906`, gold `#e0a91b` / `#f5c84c`, cream ink `#f3ead8`, logo parchment `#d6c5aa`. Violet `#7b3cff` stays for the Game Studio. |
| Type | Cormorant Garamond (headings), Great Vibes (script accents such as "Zephyr" and "Forward."), Inter (body) |
| Mark | Wasp SVG symbol (`#wasp`) for the header, footer and favicon. The full logo artwork sits on the parchment "Why Zephyr" band. |
| 3D hero | A golden wasp (procedural Three.js) hovering over a gold pedestal, wings beating, with ants walking the orbit ring |

The original blue look is kept for reference in `reference/`.

| Area | Decided in v0 (kept) |
|---|---|
| Sections | Nav → Hero → Products (6) → Services + Game Studio → Why Zephyr + Help → Contact → Footer |
| Products | SafeSpace, ShiftMate SA, DocuFlow AI, CVForge, ECHOLOCK, Fieldnotes |
| Behaviour | Product modals, site search, dropdown nav, mobile menu, contact form (demo), portal sign-in (stub) |

What's missing: the 3D, real pages per product/service, a working contact form, legal pages, SEO, hosting.

## 2. Tech stack

| Concern | Choice | Why |
|---|---|---|
| Framework | **Astro** (static-first) | Sends no JS by default, so pages stay fast. 3D loads as an island only where it's used. Multi-page and good for SEO. |
| 3D | **Three.js** (lazy-loaded) | Full control over materials, bloom and performance. Loads only on the hero, after first paint. |
| Styling | Plain CSS with design tokens (CSS variables from v0) | The v0 CSS is already clean, so a framework would add weight for no gain. |
| Content | Astro content collections (Markdown/JSON) | Products, services and legal pages can be edited without touching layout code. |
| Forms | Serverless endpoint + transactional email (Resend or similar) to `info@zephyrconsulting.co.za` | No third-party form branding. Includes spam protection (honeypot + Turnstile). |
| Hosting | **Vercel** or **Cloudflare Pages** (decide in Phase 5) | Free tier, previews on every PR, edge CDN near SA (JNB PoP on Cloudflare). |
| Repo / CI | GitHub `zephyr-3D` + GitHub Actions (build, lint, Lighthouse) | |

## 3. Site map

```
/                      Home (3D hero + all v0 sections)
/products              Product overview
/products/[slug]       safespace · shiftmate · docuflow · cvforge · echolock · fieldnotes
/services              IT Consulting, Custom Dev, Business Software, Automation, Digital Transformation, Support
/business-solutions    Packages for SMEs
/game-studio           ECHOLOCK + upcoming titles (violet sub-brand)
/about                 Story, team, values
/support               Support centre, FAQ, licence help, log a ticket
/contact               Form + details
/legal/privacy         POPIA-compliant privacy policy
/legal/terms  /legal/refunds  /legal/subscriptions  /legal/licence
```

## 4. Phases

### Phase 0 — Foundation ✅ (this commit)
- [x] Create the GitHub repo `zephyr-3D`, Astro project and reference files
- [x] Port the v0 design 1:1 into an Astro layout, components and a data file
- [x] First Three.js hero: extruded bevelled chrome Z, stacked pedestal with neon rings, orbit ring, 4 holo panels,
      skyline, particles, bloom, pointer parallax
- [x] Fallbacks: the original SVG scene shows until WebGL is ready (and stays if WebGL is missing). Respects
      `prefers-reduced-motion`. Pauses when off-screen or the tab is hidden.

### Phase 1 — 3D polish (in progress, branch `phase-1-3d-polish`)
- [x] Match the mockup more closely: light column, glowing floor grid, skyline with instanced lit windows and glowing roof edges
- [x] Scroll choreography: as the hero scrolls away, the Z turns, the panels spread out, and the camera rises and pulls back
- [x] Adaptive quality: weak devices start without bloom at DPR 1.25. If frame times average below ~40 fps,
      bloom drops first, then resolution
- [x] Fix: the animation no longer jumps when the hero scrolls back into view (time only advances while running)
- [x] Tilt-on-hover product cards with a glare highlight (fine pointers only, respects reduced motion)
- [x] Fix nav crowding: wider header container, tighter items, "Get Started" hidden from 1241 to 1499px, hamburger at 1240px or below
- [x] Brand decision: **full gold rebrand** to the wasp logo (palette, type, logo lockup, parchment band,
      OG image, favicon), and the 3D hero became a golden wasp with ants walking the orbit ring
- [ ] Get a vector (SVG) version of the logo from the designer. The current PNG has a baked-in parchment background.
- [ ] Optional: replace the procedural wasp with a modelled GLB (Blender), Draco-compressed, under 300 KB
- [ ] ECHOLOCK 3D accent in the Game Studio panel (waiting on real key art)
- [ ] Measure on a real mid-range Android (target 60 fps)

### Phase 2 — Pages and content (in progress, branch `phase-2-cms-pages`)
- [x] **Supabase catalogue (no-code products and services):** `catalog_items` table with RLS (public reads published rows only).
      The site reads it at build time and generates `/products/<slug>/` and `/services/<slug>/` pages, listings, nav
      dropdowns, search and contact topics. Build fails safely if Supabase is unreachable. Guide: `docs/CATALOGUE.md`
- [x] Multi-page site: Home, About, Services, Products, Game Studio, Business Solutions, Support (FAQ, ticket, licence), Contact
- [x] Connect the real Supabase project: migrations applied, catalogue seeded, all 5 Edge Functions deployed, email alerts wired via Vault
- [ ] Set up the host deploy hook and the Supabase webhook for auto-publish (after choosing the host)
- [x] Customer login page `/login/` (sign in / create account, gold wasp coin, Supabase Auth). Setup: `docs/ACCOUNTS.md`
- [x] Account required to buy products (`/checkout/`) and log tickets (`/support/ticket/`); `/account/` lists a customer's orders and tickets. Contact stays open
- [x] My account dashboard: orders, payments, subscriptions, ticket threads, profile, security, account deletion
- [x] Card payments with PayFast (once-off + subscriptions), email alerts (Resend), PDF invoices/credit notes/statements. Setup: `docs/PAYMENTS.md`
- [ ] Legal pages (privacy/POPIA, terms, refunds, subscriptions, licence). The footer links go to Contact for now.

Original Phase 2 notes:
- Content collections for products, services and legal text
- A page for each product: hero, features, pricing (SafeSpace: free download + 14-day trial, then R25/m inside the app · ShiftMate Pro R39.99/m or R299.99/y · CVForge R15 per CV),
  screenshots, store links
- Game Studio sub-site in the violet theme, with the ECHOLOCK trailer and screenshots
- About, Support (FAQ and ticket form), Business Solutions

### Phase 3 — Functionality
- Contact and ticket forms go to email (serverless function), with validation and spam protection
- Search across all pages (build-time index, e.g. Pagefind)
- *Later / optional:* customer portal (Supabase auth) for licences and downloads, and payments via PayFast or Yoco

### Phase 4 — Quality
- Accessibility: WCAG 2.2 AA, keyboard and focus, modal focus trap, colour contrast
- SEO: per-page meta, Open Graph images, `sitemap.xml`, `robots.txt`, schema.org `Organization` and `SoftwareApplication`
- Lighthouse 90+ on all four categories (mobile), checked in CI
- Cross-browser and device testing (Chrome, Safari iOS, Samsung Internet, Firefox)

### Phase 5 — Launch
- Choose the host, connect `zephyrconsulting.co.za` (DNS at the .co.za registrar), HTTPS
- Privacy-friendly analytics (Plausible, Umami or Cloudflare Web Analytics)
- Set up email DNS (SPF/DKIM/DMARC) for form delivery
- Go-live checklist, then a 404 page, redirects and uptime monitoring

## 5. Decisions needed from the owner
1. **Hosting:** Vercel or Cloudflare Pages?
2. **Form email provider:** Resend (recommended) or another?
3. Are the **customer portal and payments** in v1, or after launch?
4. **Assets:** real ECHOLOCK key art, product screenshots, team photos, and a final logo SVG
5. **Legal copy:** who supplies or approves the POPIA privacy policy and terms?

## 6. Working agreement
- `main` is always deployable. Each piece of work goes on a branch and gets a PR with a preview deploy.
- Track work as GitHub Issues, one per checklist item above, grouped into milestones Phase 1–5.
