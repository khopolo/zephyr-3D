# Card payments, email alerts, invoices and statements

> **Switched off (30 November 2026).** Every Zephyr app now takes payment inside the app, so the website has no checkout:
> `/checkout/` and the account page's orders, payments and subscriptions tabs were removed, every website plan is inactive,
> and the database refuses new orders (migration `20261204000000_apps_paid_in_app.sql`). The tables and Edge Functions
> below are kept for now. This document describes how the website checkout used to work.

How the money side works and how to switch it on. Read `docs/ACCOUNTS.md` first (customer accounts).

## How it works

```
Customer ── Buy ──► /checkout/ ── picks a plan ──► order saved (amount set by the database)
                                                     │
              payfast-checkout function ◄────────────┘  signs the PayFast form
                         │
                         ▼
                     PayFast  ── customer pays by card / Instant EFT ──►  back to /checkout/complete/
                         │
                         └── ITN (server-to-server) ──► payfast-itn function
                                                         ├─ checks signature + asks PayFast to confirm + checks amount
                                                         ├─ records the payment (transactions, INV-000123)
                                                         ├─ order → paid; creates/extends the subscription
                                                         └─ emails the customer a receipt and you an alert
```

- **Once-off** plans (e.g. CVForge, R15 per CV) are a single payment.
- **Monthly / yearly** plans (ShiftMate Pro R39.99/month or R299.99/year) become PayFast subscriptions. **SafeSpace is not sold here:** it is downloaded from its product page and subscribed to inside the Android app (14-day trial, then R25/month through the app's own PayFast setup). Its website plan is switched off and the database refuses SafeSpace orders (migration `20261203000000_safespace_app_only.sql`). PayFast charges the card each
  period and notifies us; each renewal is recorded and extends the plan. When the customer turns auto-renew off in
  their account, the `subscription-cancel` function cancels the debit at PayFast; the plan stays active until the
  paid period ends, then a daily job ends it.
- **Products without plans** keep the old flow: the order is "pending" and you email payment details.
- **Email alerts** (via Resend) go to you for every new order, paid payment, failed payment, new ticket, customer
  reply and auto-renew cancellation. Customers get a receipt, a ticket confirmation, and an email when you reply.
- **PDFs**: customers download an invoice (or credit note for a refund) for every payment, and a statement for any
  date range, from **My account → Orders & payments**. Documents are numbered in sequence: `INV-000001`, `CN-000002`…

## Server pieces (Supabase Edge Functions, in `supabase/functions/`)

| Function | Called by | Does |
|---|---|---|
| `payfast-checkout` | Signed-in customer | Builds and signs the PayFast payment form for their order |
| `payfast-itn` | PayFast | Confirms payments, records them, manages subscriptions, sends receipts and alerts |
| `subscription-cancel` | Signed-in customer | Turns auto-renew off (cancels the PayFast debit) |
| `notify` | Database triggers | Emails for new orders, tickets and ticket replies |
| `documents` | Signed-in customer | Generates invoice / credit note / statement PDFs (their own records only) |

## Setup, step by step

### 1. Database
In the Supabase **SQL Editor**, run the migrations in order (each once):
`20261128000000_catalog.sql` → `20261129000000_accounts.sql` → `20261130000000_payments_notifications.sql`.

The last one adds the current plans (ShiftMate Pro R39.99/month and R299.99/year; CVForge R15
per CV; the SafeSpace plan it adds is switched off again by `20261203000000_safespace_app_only.sql`), matching the Terms and Refund Policy. If you change a price, update `src/content/legal/` too. Edit prices,
add plans or untick `active` in **Table Editor → product_plans**. `item_slug` must match the product's slug.

### 2. Accounts you need
- **PayFast** merchant account (payfast.io). For testing, create a free **sandbox** account at
  sandbox.payfast.co.za. In *Settings → Developer settings*, set a **passphrase** (required for subscriptions) and
  enable **Recurring billing**.
- **Resend** account (resend.com). Add and verify the domain `zephyrconsulting.co.za` (it gives you DNS records to
  add at your domain host), then create an API key.

### 3. Function secrets
Install the Supabase CLI (already in this repo: `npx supabase`), log in and link the project once:
```
npx supabase login
npx supabase link --project-ref <your-project-ref>
```
Then set the secrets (use your own values):
```
npx supabase secrets set \
  SITE_URL=https://zephyrconsulting.co.za \
  PAYFAST_SANDBOX=true \
  PAYFAST_MERCHANT_ID=<id> PAYFAST_MERCHANT_KEY=<key> PAYFAST_PASSPHRASE=<passphrase> \
  RESEND_API_KEY=<re_...> \
  MAIL_FROM="Zephyr Consulting <billing@zephyrconsulting.co.za>" \
  STAFF_EMAIL=info@zephyrconsulting.co.za \
  NOTIFY_SECRET=<long random string> \
  COMPANY_NAME="Zephyr Consulting (Pty) Ltd" COMPANY_ADDRESS="<street, city, postal code>" \
  COMPANY_REG_NO=<CIPC number>
```
**Alternative for `RESEND_API_KEY` and `NOTIFY_SECRET`: store them in Vault.** If a function secret isn't set, the
functions read it from Vault instead (migration `20261202000000_vault_secrets.sql`). In the SQL Editor:
```sql
select vault.create_secret('re_...', 'resend_api_key');   -- update later: see "Changing a Vault secret" below
```
`notify_secret` in Vault (step 5) then also serves as `NOTIFY_SECRET`. A value set under Edge Functions → Secrets
always wins over Vault.

Optional: `COMPANY_VAT_NO` once you're VAT-registered. Invoices then become **Tax invoices** showing 15% VAT
(prices are treated as VAT-inclusive).

### 4. Deploy the functions
```
npx supabase functions deploy payfast-checkout payfast-itn subscription-cancel notify documents delete-account
```
`supabase/config.jsonc` already marks `payfast-itn` and `notify` as public (they check PayFast's signature / the
`NOTIFY_SECRET` themselves); the others require a signed-in customer.

### 5. Turn on email alerts from the database
In the SQL Editor (same `NOTIFY_SECRET` as above):
```sql
select vault.create_secret('https://<your-project-ref>.supabase.co/functions/v1/notify', 'notify_url');
select vault.create_secret('<the same long random string>', 'notify_secret');
```
**Changing a Vault secret** (e.g. a rotated Resend key):
```sql
select vault.update_secret((select id from vault.secrets where name = 'resend_api_key'), 're_new...');
```
Running functions cache a Vault secret for as long as they stay warm (minutes), so a change can take a little while to apply.
Also make sure **Database → Extensions** has `pg_net` and `pg_cron` enabled (the migration tries to enable them and
schedules the daily subscription-expiry job; if pg_cron was off, re-run the migration after enabling it).

### 6. Test in the sandbox
1. With `PAYFAST_SANDBOX=true`, buy CVForge on the site with a test account. Pay with the sandbox's test wallet.
2. You should land on "Payment received", get a receipt email, and see the order as **Paid** with an **Invoice PDF**
   under My account. You (STAFF_EMAIL) get a "Paid" alert.
3. Buy ShiftMate Pro (monthly): a subscription appears under **Subscriptions**. Turn auto-renew off and check the
   subscription shows as cancelled in the PayFast sandbox dashboard.
4. Log a ticket, reply to it in Table Editor → `ticket_messages`, and check both emails arrive.

### 7. Go live
`npx supabase secrets set PAYFAST_SANDBOX=false PAYFAST_MERCHANT_ID=<live> PAYFAST_MERCHANT_KEY=<live> PAYFAST_PASSPHRASE=<live>`
(no redeploy needed). Do one small real purchase and refund it in the PayFast dashboard.

## Refunds
Refund in the PayFast dashboard, then record it so the customer sees it and gets a credit note: in
**Table Editor → transactions** add a row with `user_id`, `order_id`, `kind` = `refund`, `amount`, `method`
(e.g. `Card (PayFast)`), `description`; and set the order's status to `refunded`.

## Security notes
- Prices and amounts are never taken from the browser: the order's amount comes from `product_plans` (database
  trigger), the PayFast form is signed on the server, and the ITN is only accepted if the signature matches,
  PayFast's validate endpoint answers `VALID` and the amount equals the order's amount.
- Each PayFast payment is recorded once (unique `provider_payment_id`), so PayFast's retries can't double-count.
- Customers can only read their own orders, payments, subscriptions and documents (row level security), and can't
  insert payments or change statuses.
- Card details never touch our servers: customers pay on PayFast's page.

## Tested so far / not yet
- ✅ Database rules and triggers (in-memory Postgres test suite).
- ✅ PayFast signature: the public PayFast sandbox accepts our signed subscription form and rejects a tampered one.
- ✅ PDF invoice and multi-page statement output.
- ✅ Functions type-check (Deno).
- ⏳ Not yet run end to end: a real sandbox payment through to the ITN, Resend delivery, and the deployed
  functions. Do step 6 after deploying.
