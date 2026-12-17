# Customer accounts (/login/)

Customers sign in or create an account at **/login/** (the person icon in the header). The page uses
**Supabase Auth** in the browser with the same `SUPABASE_URL` and publishable key as the catalogue, so there is
no server to run. Until those are set, the page still shows, and submitting tells people accounts aren't live yet.

## One-time setup in Supabase

1. **Authentication → URL Configuration**
   - Site URL: `https://zephyrconsulting.co.za`
   - Redirect URLs: add `https://zephyrconsulting.co.za/login/**` and `http://localhost:4321/login/**`
2. **Authentication → Sign In / Providers → Email**: keep it on. Leave "Confirm email" on, so new customers
   confirm their address before they can sign in. Set the minimum password length to **12** to match the form.
3. **Social sign-in (optional)**: enable Google (and any others) under Providers with the client ID and secret
   from the provider. List the ones you enabled in `SUPABASE_AUTH_PROVIDERS` (e.g. `google,facebook`) and
   rebuild the site. No social providers are shown by default; configured providers that Supabase reports as
   disabled are hidden at build time.
4. **Authentication → Emails**: edit the "Confirm signup" and "Reset password" templates with Zephyr branding.
   Set up custom SMTP for customer emails: the built-in sender is rate-limited and only sends to authorised team addresses.
5. **Authentication → Rate Limits**: keep the defaults or lower them (sign-in and sign-up per IP, emails per hour).
6. **Authentication → Attack Protection**: turn on **leaked password protection** (paid plans) and, once a
   Cloudflare Turnstile site key exists, **CAPTCHA** (the login form then needs the Turnstile widget).
7. **Authentication → Multi-Factor**: allow **TOTP** (authenticator apps), and turn it on for every staff account.
8. **Advisors → Security Advisor**: run it after every migration and fix anything it reports.

## What the page does

- **Sign in** with email + password, or a social button. "Remember me" keeps the session after the browser
  closes; unticked, it ends with the tab.
- **Create account** with full name (saved as `full_name` in the user's metadata), email and password.
- **Forgot password?** emails a reset link that brings the customer back to /login/ to choose a new password.
- `?next=/some/page/` sends the customer to that page after signing in, e.g. a "Sign in to buy" link on a
  product page can use `/login/?next=/products/cvforge/`. Only same-site paths are accepted.
- `/login/#signup` opens straight on the Create account side.

Customers appear in Supabase under **Authentication → Users**.

## What needs an account

| Action | Page | Account? |
|---|---|---|
| Download SafeSpace | `/products/safespace/` | **Yes** |
| Log a ticket / request support | `/support/ticket/` (`?type=licence`, `?type=billing` preselect a category) | **Yes** |
| Manage the account | `/account/` | **Yes** |
| Contact us, ask a question, request a service | `/contact/` | No |

### Private app downloads

The website's Supabase project must have all migrations applied, including
`20261210000000_private_app_downloads.sql`. Upload `SafeSpace.apk` to the private
`zephyr-app-downloads` Storage bucket in that project. Signed-in customers get a short-lived signed download URL;
anonymous visitors cannot create one. Upload replacement APKs to the same bucket and path. New downloadable
products can be added in the catalogue without code; see [CATALOGUE.md](CATALOGUE.md).

The old SafeSpace APK is in a **different project** at a public URL. Making the website bucket private does not
protect that old copy. Before claiming downloads require an account, remove public access to the old copy after
checking whether existing SafeSpace update links depend on it. Test signup, signed-in download, and anonymous
access against the deployed projects. Until the migration and upload are complete, the website download fails.

Signed-out visitors who open an account-only page are sent to /login/ with a "please sign in" note, then brought
straight back after signing in or confirming a new account. Products with an external store link (`cta_url`, e.g.
Google Play) still link to the store, because the purchase happens there.

## The customer's account page (/account/)

| Tab | What the customer can do |
|---|---|
| **Overview** | Counts of active subscriptions, orders and open tickets, plus recent activity |
| **Orders & payments** | Every order with its status; cancel an order that isn't paid yet. Every payment and refund. |
| **Subscriptions** | View only: each app's plan, price, status, renewal or end date and recent payments, and where to change it (see below) |
| **Support** | All tickets; open one to read the conversation, reply, or close it. "Log a ticket" for a new one. |
| **Profile** | Name, phone, company (for invoices), marketing emails on/off |
| **Security** | Change password (asks for the current one), change email (confirmed by link), sign out of all devices, **delete account** |

Links like `/account/#support` open a tab directly.

### Where the Subscriptions tab gets its information

Each app bills inside the app and keeps its own records. The `my-subscriptions` Edge Function sends the customer's
confirmed email address to each app's server and shows the answer; nothing is stored here. Rows in this database's own
`subscriptions` table are shown too. To connect an app:

1. In the app: apply its `website_user_id` migration, set `WEBSITE_LOOKUP_SECRET` (a new random value of at least 32
   characters for each app) and deploy.
2. Here, in Vault: `lookup_url_<app>` and `lookup_secret_<app>` (the same secret), where `<app>` is `safespace`,
   `docuflow` or `patrolmate`.

| App | Address to put in `lookup_url_<app>` |
|---|---|
| SafeSpace | `https://<project>.supabase.co/functions/v1/website-subscriptions` |
| DocuFlow | `https://<app address>/api/website/subscriptions` |
| PatrolMate | `https://<app address>/api/website/subscriptions` |

Until then the tab tells customers to check inside that app. It never says "no subscription" for an app it couldn't ask.

## Database setup (once)

Run `supabase/migrations/20261129000000_accounts.sql` in the Supabase SQL Editor, after the catalogue migration.
Customers only ever see their own rows. They can't set prices, amounts or statuses, or edit or delete records; the
few changes they may make (cancel an unpaid order, auto-renew on/off, close a ticket, delete their account) go
through checked database functions.

| Table | Who adds rows | What it holds |
|---|---|---|
| `orders` | Customer, at checkout | `ZO-…` reference, product and price (copied from the catalogue), note, status |
| `transactions` | **Staff** (later: payment webhook) | `ZP-…` payments and refunds: amount (rand), method, description, status |
| `subscriptions` | **Staff** (later: payment provider) | `ZS-…` plan, price, status, `current_period_end`, `cancel_at_period_end` |
| `support_tickets` | Customer | `ZT-…` reference, category, product, subject, first message, status |
| `ticket_messages` | Customer or **staff** | The conversation on a ticket |

## Staff: day-to-day in the Table Editor

Every staff row needs the customer's **`user_id`**: copy it from one of their orders or tickets, or from
**Authentication → Users**.

- **New order** (`pending`): email payment details. When paid, add a `transactions` row (`user_id`, `order_id`,
  `amount`, `method`, `description`) and set the order to `paid`, then `fulfilled` once delivered.
- **Refund**: add a `transactions` row with `kind` = `refund`, and set the order to `refunded`.
- **New subscription**: add a `subscriptions` row (`user_id`, `item_name`, `plan`, `price_label`,
  `current_period_end`). Each month, add a `transactions` row with `subscription_id` and move `current_period_end`
  on. If the customer turned auto-renew off (`cancel_at_period_end` = true), don't bill again: set `status` to
  `cancelled` at the end of the period.
- **Reply to a ticket**: add a `ticket_messages` row with the `ticket_id` and your `body` (author is `staff`
  automatically), and set the ticket to `waiting_on_customer` if you need an answer. A customer reply re-opens it.
- Statuses: tickets `open` → `in_progress` / `waiting_on_customer` → `resolved` / `closed`;
  orders `pending` → `awaiting_payment` → `paid` → `fulfilled` (or `cancelled` / `refunded`).

## Account deletion (POPIA)

Customers delete their own account under **Security**. This goes through the `delete-account` Edge Function, which
first **cancels any PayFast debit at PayFast**; if PayFast can't be reached, nothing is deleted and the customer is asked
to try again (so nobody is charged after deleting their account). Their login, profile, tickets and messages are then
deleted and any active subscription is cancelled. The database function `delete_account` can only be called by the
service role; customers can't delete directly. Orders, payments and subscriptions are **kept for tax and company records** (5 years under the Tax Administration Act,
up to 7 years under the Companies Act) but
detached from the person: no user id, no email, no notes.

## Payments, email alerts and PDFs

Online card payments (PayFast), email alerts and invoice/statement PDFs are described in `docs/PAYMENTS.md`.
