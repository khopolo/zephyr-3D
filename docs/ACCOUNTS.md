# Customer accounts (/login/)

Customers sign in or create an account at **/login/** (the person icon in the header). The page uses
**Supabase Auth** in the browser with the same `SUPABASE_URL` and publishable key as the catalogue, so there is
no server to run. Until those are set, the page still shows, and submitting tells people accounts aren't live yet.

## One-time setup in Supabase

1. **Authentication → URL Configuration**
   - Site URL: `https://zephyrconsulting.co.za`
   - Redirect URLs: add `https://zephyrconsulting.co.za/login/**` and `http://localhost:4321/login/**`
2. **Authentication → Sign In / Providers → Email**: keep it on. Leave "Confirm email" on, so new customers
   confirm their address before they can sign in. Set the minimum password length to 8 to match the form.
3. **Social sign-in (optional)**: enable Google (and any others) under Providers with the client ID and secret
   from Google Cloud. List the ones you enabled in `SUPABASE_AUTH_PROVIDERS` (e.g. `google,facebook`).
4. **Authentication → Emails**: edit the "Confirm signup" and "Reset password" templates with Zephyr branding.
   For real volume, set up custom SMTP (the built-in sender is rate-limited).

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
| Buy a product | `/checkout/?item=<slug>` (the **Buy** button on each product page) | **Yes** |
| Log a ticket / request support | `/support/ticket/` (`?type=licence`, `?type=billing` preselect a category) | **Yes** |
| Manage the account | `/account/` | **Yes** |
| Contact us, ask a question, request a service | `/contact/` | No |

Signed-out visitors who open an account-only page are sent to /login/ with a "please sign in" note, then brought
straight back after signing in or confirming a new account. Products with an external store link (`cta_url`, e.g.
Google Play) still link to the store, because the purchase happens there.

## The customer's account page (/account/)

| Tab | What the customer can do |
|---|---|
| **Overview** | Counts of active subscriptions, orders and open tickets, plus recent activity |
| **Orders & payments** | Every order with its status; cancel an order that isn't paid yet. Every payment and refund. |
| **Subscriptions** | Plan, price, status and renewal date; turn auto-renew off (plan runs to the end of the period) or back on |
| **Support** | All tickets; open one to read the conversation, reply, or close it. "Log a ticket" for a new one. |
| **Profile** | Name, phone, company (for invoices), marketing emails on/off |
| **Security** | Change password (asks for the current one), change email (confirmed by link), sign out of all devices, **delete account** |

Links like `/account/#support` open a tab directly.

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

Customers delete their own account under **Security**. Their login, profile, tickets and messages are deleted and any
active subscription is cancelled. Orders, payments and subscriptions are **kept for tax and company records** (5 years under the Tax Administration Act,
up to 7 years under the Companies Act) but
detached from the person: no user id, no email, no notes.

## Payments, email alerts and PDFs

Online card payments (PayFast), email alerts and invoice/statement PDFs are described in `docs/PAYMENTS.md`.
