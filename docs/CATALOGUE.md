# Managing products & services (no code)

The website builds its Products and Services pages from a Supabase table called **`catalog_items`**.
Add, edit or hide items there and the site updates by itself.

## Day-to-day: add or change an item

1. Open your Supabase project, then **Table Editor**, then **catalog_items**.
2. Click **Insert row** (or edit an existing row) and fill in:

| Column | What to put | Example |
|---|---|---|
| `kind` | **`product`** or **`service`**. Decides where it appears. | `service` |
| `slug` | Web address part: lowercase, numbers and dashes only | `cyber-security-audit`, which becomes `/services/cyber-security-audit/` |
| `name` | Display name | `Cyber Security Audit` |
| `tagline` | One short line, shown on cards and at the top of the page | `Find the gaps before attackers do.` |
| `description` | Main text. Leave a blank line between paragraphs. | |
| `features` | Bullet points (click the field and add one per item) | `{"Vulnerability scan","Prioritised fix list"}` |
| `price_label` | Optional free text (products only; services never show a price, customers request a quotation) | `From R4,500` |
| `category` | Groups items on the listing pages. Special values below. | `IT Services` |
| `icon` | Optional built-in icon (list below) | `shield-star` |
| `image_url` | Optional picture (must start with `https://`). Replaces the icon. | Supabase Storage public URL |
| `accent` | `gold` (default), `amber` or `violet` | `gold` |
| `access_type` | For products: `coming-soon` (default), `enquire` (SaaS demo), `download`, `play` or `open`. See below. | `download` |
| `download_path` | For `download`: file name in the private download bucket. | `MyApp.apk` |
| `cta_label` / `cta_url` | For `play` or `open`: button label and HTTP(S) address. Do not use a public download link. | `Play free` / `https://game.example.com` |
| `access_note` | Optional explanation shown beside a `play` or `open` button. | `Free to play in your browser` |
| `featured` | Tick to show on the home page | ✓ |
| `sort_order` | Lower numbers come first | `70` |
| `published` | **Tick to put it live.** Untick to hide it without deleting. | ✓ |

3. Save. The site rebuilds automatically (see "Auto-publish" below), and the item appears within about a minute:
   its own page, the Products or Services listing, the nav dropdown, site search and the contact-form topics.

### Choose how customers access a new product

- **SaaS:** set `access_type` to `enquire` for a Request a demo button (opens the contact form); offer trials after the demo,
  not through a trial signup button. Use category `Business Software` to include it on the Business Solutions page.
  If it also needs an existing-customer web app link, use `open`, enter its `cta_url` and `cta_label`, and keep
  the `Business Software` category; it will have both demo and open buttons.
- **Downloadable app:** upload the file to the private `zephyr-app-downloads` bucket in the website's Supabase
  project, set `access_type` to `download`, and enter its exact file name in `download_path`. Use a simple
  filename with letters, numbers, dots, underscores or hyphens, starting with a letter or number; no folders.
  Published downloads require a signed-in website account. Do not make the bucket public.
- **Browser game:** set `access_type` to `play`, provide `cta_url` and `cta_label`, and use category `Game`.
- **Not ready:** leave `access_type` as `coming-soon`.

SafeSpace, DocuFlow, ECHOLOCK and PatrolMate have existing product-specific code and retain their special pages or
access settings. The steps above apply to new products; their catalogue descriptions, features, prices and images
control their standard pages.

### Special categories
- **`Game`** (products): also listed on **Game Studio**. The first one is featured there.
- **`Business Solutions`** (services): also listed on **Business Solutions**.
- **`Business Software`** (products): also listed on **Business Solutions** under "Our business software"; product
  pages include a Request a demo button (opens the contact form).

### Built-in icons
`shield-star` · `calendar-clock` · `doc-ai` · `cv` · `gamepad` · `notes` · `consulting` · `website` · `code` · `software` ·
`automation` · `transform` · `support` · `spark` (default)

### Pictures
In Supabase, open **Storage**, create a **public** bucket called `catalog` and upload the image. Click **Get URL** and
paste it into `image_url`. Square images (at least 256×256) work best.

### Safety rules built into the site
- Only rows with `published = true` are ever read, and the database enforces this (Row Level Security).
- Links must start with `http(s)://`, and images must use `https://`. Anything else is ignored.
- Rows with an invalid `slug` are skipped, and the build log shows a warning.
- If Supabase can't be reached during a build, the build **fails**, so the live site keeps its last good version and
  never goes blank.

---

## One-time setup

### 1. Create the table
Supabase Dashboard, then **SQL Editor**:
1. Apply all SQL files in `supabase/migrations/` in filename order, including the private-download migration.
2. Paste and run `supabase/seed.sql` (starter products and services, already published).

Or, with the Supabase CLI linked to the project, run `supabase db push`. The seed is generated from
`src/data/catalog.seed.json` with `npm run seed:sql`.

The ECHOLOCK copy update is also in `supabase/migrations/20261206000000_echolock_catalog_details.sql`, so existing
catalogue rows receive it when migrations are applied. The generated seed inserts missing rows only.

### 2. Connect the website
In Supabase, open **Project Settings**, then **API**, and copy the **Project URL** and the **publishable** key (or the legacy
**anon** key). Set them as environment variables on the host, and in a local `.env` file (see `.env.example`):

```
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

These keys are safe to expose: they can only *read published* rows. **Never** use the `service_role` / secret key here.

Without these variables, the site builds from `src/data/catalog.seed.json` (useful for local development).

### 3. Auto-publish (rebuild when the table changes)
1. On the host, create a **Deploy Hook** URL:
   - Vercel: Project, then Settings, then Git, then Deploy Hooks
   - Netlify: Site configuration, then Build & deploy, then Build hooks
   - Cloudflare Pages: Settings, then Builds, then Deploy hooks
2. In Supabase, open **Database**, then **Webhooks**, then **Create a new hook**:
   - Table: `catalog_items`. Events: **Insert, Update, Delete**
   - Type: **HTTP Request**, Method **POST**, URL: *the deploy hook URL*
3. Save. Every change to the table now triggers a fresh build, about 1 minute until it's live.

Treat the deploy hook URL like a password: anyone who has it can trigger builds.
