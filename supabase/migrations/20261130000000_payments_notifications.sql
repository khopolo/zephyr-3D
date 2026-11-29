-- Online card payments (PayFast), email alerts and invoice numbering.
-- Run after 20261129000000_accounts.sql.
--
-- * product_plans: the real, numeric prices customers can pay online (catalog_items.price_label stays display text).
--   A product with no active plans keeps the "we'll email payment details" checkout.
-- * Orders carry the chosen plan and amount (filled by the database from product_plans, never by the browser).
-- * Payments arrive from PayFast via the payfast-itn Edge Function, which records them in `transactions`
--   (each gets a sequential document number: INV-000001 for payments, CN-000002 for refunds/credit notes)
--   and creates/extends `subscriptions` for recurring plans.
-- * New orders, tickets and ticket replies call the `notify` Edge Function (via pg_net) to email staff/customers.

-- ============ Plans (prices) ============
create table if not exists public.product_plans (
  id          uuid primary key default gen_random_uuid(),
  item_slug   text not null,                         -- catalog_items.slug of the product
  code        text not null,                         -- short id, e.g. 'once', 'pro-monthly', 'pro-yearly'
  name        text not null,                         -- shown to customers, e.g. 'Pro (monthly)'
  amount      numeric(12, 2) not null check (amount >= 5),   -- rand, VAT inclusive (PayFast minimum is R5)
  billing     text not null default 'once' check (billing in ('once', 'month', 'year')),
  description text,                                  -- optional one-liner under the plan name
  active      boolean not null default true,
  sort_order  integer not null default 100,
  created_at  timestamptz not null default now(),
  unique (item_slug, code)
);
comment on table public.product_plans is 'Prices customers can pay online with PayFast. billing: once | month | year.';
alter table public.product_plans enable row level security;
drop policy if exists "Public can read active plans" on public.product_plans;
create policy "Public can read active plans" on public.product_plans for select to anon, authenticated using (active);
grant select on public.product_plans to anon, authenticated;

-- ============ New columns ============
alter table public.orders
  add column if not exists plan_id  uuid references public.product_plans (id) on delete set null,
  add column if not exists amount   numeric(12, 2),
  add column if not exists billing  text check (billing in ('once', 'month', 'year')),
  add column if not exists paid_at  timestamptz;

alter table public.subscriptions
  add column if not exists plan_id        uuid references public.product_plans (id) on delete set null,
  add column if not exists amount         numeric(12, 2),
  add column if not exists billing        text check (billing in ('month', 'year')),
  add column if not exists provider       text not null default 'manual' check (provider in ('manual', 'payfast')),
  add column if not exists provider_token text unique;   -- PayFast subscription token (used to cancel)

create sequence if not exists public.document_no_seq;
alter table public.transactions
  add column if not exists document_no         text unique,
  add column if not exists provider            text not null default 'manual' check (provider in ('manual', 'payfast')),
  add column if not exists provider_payment_id text unique,  -- PayFast pf_payment_id: makes ITN handling idempotent
  add column if not exists fee                 numeric(12, 2),
  add column if not exists net                 numeric(12, 2);

-- The customer may now choose a plan when ordering.
grant insert (plan_id) on public.orders to authenticated;

-- ============ Order insert: fill product + plan details from the database ============
create or replace function public.accounts_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare item record; p record;
begin
  if auth.uid() is null then return new; end if;   -- staff insert from the dashboard: keep what they typed
  new.user_id := auth.uid();
  select u.email into new.email from auth.users u where u.id = new.user_id;
  if tg_table_name = 'orders' then
    select c.name, c.price_label into item
      from public.catalog_items c
     where c.kind = 'product' and c.slug = new.item_slug and c.published;
    if not found then
      raise exception 'Unknown product: %', new.item_slug using errcode = '23503';
    end if;
    new.item_name := item.name;
    new.price_label := item.price_label;
    new.amount := null; new.billing := null;
    if new.plan_id is not null then
      select pl.name, pl.amount, pl.billing into p
        from public.product_plans pl
       where pl.id = new.plan_id and pl.item_slug = new.item_slug and pl.active;
      if not found then
        raise exception 'That plan is not available for %', item.name using errcode = '23503';
      end if;
      new.amount := p.amount;
      new.billing := p.billing;
      new.price_label := p.name || ' · R' || to_char(p.amount, 'FM999G999G990D00')
        || case p.billing when 'month' then '/month' when 'year' then '/year' else '' end;
    end if;
  end if;
  return new;
end $$;

-- ============ Sequential document numbers on transactions ============
create or replace function public.transactions_before_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.document_no is null then
    new.document_no := case when new.kind = 'refund' then 'CN-' else 'INV-' end
                       || lpad(nextval('public.document_no_seq')::text, 6, '0');
  end if;
  return new;
end $$;
drop trigger if exists transactions_before_insert on public.transactions;
create trigger transactions_before_insert before insert on public.transactions
  for each row execute function public.transactions_before_insert();

-- ============ Subscriptions: online (PayFast) ones are cancelled through the subscription-cancel function ============
create or replace function public.set_subscription_renewal(p_subscription uuid, p_renew boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.subscriptions set cancel_at_period_end = not p_renew
   where id = p_subscription and user_id = auth.uid() and provider = 'manual'
     and status in ('trialing', 'active', 'past_due');
  if not found then raise exception 'This subscription can''t be changed here. Please log a billing ticket.'; end if;
end $$;

-- End subscriptions whose auto-renew was turned off once their paid period is over (run daily, see below).
create or replace function public.expire_subscriptions() returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  update public.subscriptions
     set status = 'cancelled', cancelled_at = coalesce(cancelled_at, now())
   where cancel_at_period_end and status in ('trialing', 'active', 'past_due')
     and current_period_end is not null and current_period_end < now();
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.expire_subscriptions() from public, anon, authenticated;

-- ============ Email alerts: call the `notify` Edge Function on new rows ============
-- Needs two Vault secrets (see docs/PAYMENTS.md):
--   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/notify', 'notify_url');
--   select vault.create_secret('<long random string, same as the NOTIFY_SECRET function secret>', 'notify_secret');
-- If they're missing, or pg_net isn't available, nothing is sent and the insert still succeeds.
do $$ begin
  create extension if not exists pg_net;
exception when others then raise notice 'pg_net not available: email alerts disabled (%)', sqlerrm;
end $$;

create or replace function public.notify_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare url text; secret text;
begin
  begin
    execute 'select (select decrypted_secret from vault.decrypted_secrets where name = ''notify_url''),
                    (select decrypted_secret from vault.decrypted_secrets where name = ''notify_secret'')'
      into url, secret;
    if url is null or secret is null then return null; end if;
    execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 5000)'
      using url,
            jsonb_build_object('table', tg_table_name, 'id', new.id),
            jsonb_build_object('Content-Type', 'application/json', 'x-notify-secret', secret);
  exception when others then
    raise warning 'notify_event failed for % %: %', tg_table_name, new.id, sqlerrm;
  end;
  return null;
end $$;
revoke execute on function public.notify_event() from public, anon, authenticated;

drop trigger if exists orders_notify on public.orders;
create trigger orders_notify after insert on public.orders for each row execute function public.notify_event();
drop trigger if exists support_tickets_notify on public.support_tickets;
create trigger support_tickets_notify after insert on public.support_tickets for each row execute function public.notify_event();
drop trigger if exists ticket_messages_notify on public.ticket_messages;
create trigger ticket_messages_notify after insert on public.ticket_messages for each row execute function public.notify_event();

-- ============ Daily job: expire ended subscriptions (pg_cron, if available) ============
do $$ begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'zephyr-expire-subscriptions';
  perform cron.schedule('zephyr-expire-subscriptions', '15 0 * * *', 'select public.expire_subscriptions()');
exception when others then raise notice 'pg_cron not available: run select public.expire_subscriptions() daily (%)', sqlerrm;
end $$;

-- ============ Example plans (edit prices in the Table Editor) ============
insert into public.product_plans (item_slug, code, name, amount, billing, description, sort_order) values
  ('safespace', 'monthly',     'SafeSpace (monthly)', 25.00,  'month', 'All SafeSpace features, billed monthly', 10),
  ('shiftmate', 'pro-monthly', 'Pro (monthly)',       39.99,  'month', 'All Pro features, billed monthly',       10),
  ('shiftmate', 'pro-yearly',  'Pro (yearly)',        299.99, 'year',  'Save 37% with yearly billing',           20),
  ('cvforge',   'per-cv',      'One CV',              15.00,  'once',  'Save and download one CV as a PDF',      10)
on conflict (item_slug, code) do nothing;
