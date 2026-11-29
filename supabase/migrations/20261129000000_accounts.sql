-- Customer accounts: orders, payments (transactions), subscriptions, support tickets with message threads,
-- and self-service account deletion.
--
-- Customers sign in with Supabase Auth on /login/ and manage everything from /account/.
-- Rules enforced here (not just in the website):
--   * Only signed-in customers can place orders, log tickets or reply, and each customer sees only their own rows.
--   * Customers can only fill in the columns granted below: never a status, a price, an amount or another user's id.
--   * The few things customers may change (cancel a pending order, turn auto-renew off/on, close a ticket, delete
--     their account) go through the security-definer functions at the bottom, which check ownership.
-- Staff manage all tables in the Supabase dashboard (Table Editor), which bypasses RLS.
--
-- Account deletion (POPIA): tickets and messages are deleted. Orders, payments and subscriptions are kept for tax
-- records (Tax Administration Act: 5 years; Companies Act: up to 7) but detached from the person: user_id becomes null and the stored email is cleared.

-- ============ Support tickets ============
create table if not exists public.support_tickets (
  id          uuid primary key default gen_random_uuid(),
  ref         text not null unique default ('ZT-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  email       text,                 -- copied from the account when the ticket is created
  category    text not null check (category in ('technical', 'licence', 'billing', 'account', 'other')),
  product     text,                 -- product/service name the ticket is about (optional)
  subject     text not null check (char_length(subject) between 3 and 150),
  message     text not null check (char_length(message) between 10 and 5000),
  status      text not null default 'open' check (status in ('open', 'in_progress', 'waiting_on_customer', 'resolved', 'closed')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.support_tickets is 'Support tickets logged by signed-in customers on /support/ticket/';
create index if not exists support_tickets_user_idx on public.support_tickets (user_id, created_at desc);
create index if not exists support_tickets_status_idx on public.support_tickets (status, updated_at desc);

-- Replies on a ticket. Customers reply from /account/#support; staff reply by inserting a row in the Table Editor
-- (author defaults to 'staff' when there is no signed-in user).
create table if not exists public.ticket_messages (
  id          uuid primary key default gen_random_uuid(),
  ticket_id   uuid not null references public.support_tickets (id) on delete cascade,
  author      text not null default 'staff' check (author in ('customer', 'staff')),
  body        text not null check (char_length(body) between 1 and 5000),
  created_at  timestamptz not null default now()
);
comment on table public.ticket_messages is 'Conversation on a support ticket. To reply as staff: insert ticket_id + body.';
create index if not exists ticket_messages_ticket_idx on public.ticket_messages (ticket_id, created_at);

-- ============ Orders ============
create table if not exists public.orders (
  id          uuid primary key default gen_random_uuid(),
  ref         text not null unique default ('ZO-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  user_id     uuid default auth.uid() references auth.users (id) on delete set null,
  email       text,
  item_slug   text not null,
  item_name   text,                 -- filled from the catalogue by the trigger below, never from the browser
  price_label text,                 -- ditto
  note        text check (note is null or char_length(note) <= 1000),
  status      text not null default 'pending' check (status in ('pending', 'awaiting_payment', 'paid', 'fulfilled', 'cancelled', 'refunded')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.orders is 'Product orders placed by signed-in customers on /checkout/';
create index if not exists orders_user_idx on public.orders (user_id, created_at desc);
create index if not exists orders_status_idx on public.orders (status, created_at desc);

-- ============ Subscriptions ============
-- Created by staff (or, later, by the payment provider integration) when a customer starts a recurring plan.
create table if not exists public.subscriptions (
  id                    uuid primary key default gen_random_uuid(),
  ref                   text not null unique default ('ZS-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  user_id               uuid references auth.users (id) on delete set null,
  email                 text,
  item_slug             text,
  item_name             text not null,           -- e.g. 'ShiftMate SA'
  plan                  text not null,           -- e.g. 'Pro (monthly)'
  price_label           text,                    -- e.g. 'R39.99/month'
  status                text not null default 'active' check (status in ('trialing', 'active', 'past_due', 'cancelled', 'expired')),
  started_at            timestamptz not null default now(),
  current_period_end    timestamptz,             -- next renewal / end date
  cancel_at_period_end  boolean not null default false,  -- customer turned auto-renew off
  cancelled_at          timestamptz,
  order_id              uuid references public.orders (id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
comment on table public.subscriptions is 'Recurring plans. cancel_at_period_end = customer turned auto-renew off: stop billing at current_period_end.';
create index if not exists subscriptions_user_idx on public.subscriptions (user_id, created_at desc);
create index if not exists subscriptions_status_idx on public.subscriptions (status, current_period_end);

-- ============ Transactions (payments and refunds) ============
-- Recorded by staff when money moves (or, later, by the payment provider webhook). Amounts in rand.
create table if not exists public.transactions (
  id               uuid primary key default gen_random_uuid(),
  ref              text not null unique default ('ZP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  user_id          uuid references auth.users (id) on delete set null,
  order_id         uuid references public.orders (id) on delete set null,
  subscription_id  uuid references public.subscriptions (id) on delete set null,
  kind             text not null default 'payment' check (kind in ('payment', 'refund')),
  amount           numeric(12, 2) not null check (amount >= 0),
  currency         text not null default 'ZAR',
  status           text not null default 'succeeded' check (status in ('pending', 'succeeded', 'failed')),
  method           text,            -- e.g. 'EFT', 'Card (PayFast)', 'Yoco'
  description      text,            -- e.g. 'CVForge once-off' or 'ShiftMate Pro, Dec 2026'
  provider_ref     text,            -- bank / gateway reference
  created_at       timestamptz not null default now()
);
comment on table public.transactions is 'Payments and refunds shown to the customer on /account/#orders. Link order_id or subscription_id where possible.';
create index if not exists transactions_user_idx on public.transactions (user_id, created_at desc);

-- ============ Triggers ============
-- Tickets and orders created by a customer: stamp their id + email; for orders, copy name/price from the catalogue.
create or replace function public.accounts_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare item record;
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
  end if;
  return new;
end $$;

-- Ticket messages: a signed-in author is always the customer.
create or replace function public.ticket_messages_before_insert() returns trigger
language plpgsql set search_path = '' as $$
begin
  if auth.uid() is not null then new.author := 'customer'; end if;
  return new;
end $$;

-- After a reply: bump the ticket; a customer reply re-opens a ticket that was waiting on them or resolved.
create or replace function public.ticket_messages_after_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.support_tickets t
     set updated_at = now(),
         status = case when new.author = 'customer' and t.status in ('waiting_on_customer', 'resolved') then 'open' else t.status end
   where t.id = new.ticket_id;
  return null;
end $$;

create or replace function public.accounts_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists support_tickets_before_insert on public.support_tickets;
create trigger support_tickets_before_insert before insert on public.support_tickets
  for each row execute function public.accounts_before_insert();
drop trigger if exists orders_before_insert on public.orders;
create trigger orders_before_insert before insert on public.orders
  for each row execute function public.accounts_before_insert();
drop trigger if exists ticket_messages_before_insert on public.ticket_messages;
create trigger ticket_messages_before_insert before insert on public.ticket_messages
  for each row execute function public.ticket_messages_before_insert();
drop trigger if exists ticket_messages_after_insert on public.ticket_messages;
create trigger ticket_messages_after_insert after insert on public.ticket_messages
  for each row execute function public.ticket_messages_after_insert();

drop trigger if exists support_tickets_touch on public.support_tickets;
create trigger support_tickets_touch before update on public.support_tickets for each row execute function public.accounts_touch();
drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders for each row execute function public.accounts_touch();
drop trigger if exists subscriptions_touch on public.subscriptions;
create trigger subscriptions_touch before update on public.subscriptions for each row execute function public.accounts_touch();

-- ============ Row Level Security ============
alter table public.support_tickets enable row level security;
alter table public.ticket_messages enable row level security;
alter table public.orders enable row level security;
alter table public.subscriptions enable row level security;
alter table public.transactions enable row level security;

drop policy if exists "Customers read own tickets" on public.support_tickets;
create policy "Customers read own tickets" on public.support_tickets
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Customers log tickets" on public.support_tickets;
create policy "Customers log tickets" on public.support_tickets
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "Customers read own ticket messages" on public.ticket_messages;
create policy "Customers read own ticket messages" on public.ticket_messages
  for select to authenticated
  using (exists (select 1 from public.support_tickets t where t.id = ticket_id and t.user_id = (select auth.uid())));
drop policy if exists "Customers reply on own open tickets" on public.ticket_messages;
create policy "Customers reply on own open tickets" on public.ticket_messages
  for insert to authenticated
  with check (exists (select 1 from public.support_tickets t where t.id = ticket_id and t.user_id = (select auth.uid()) and t.status <> 'closed'));

drop policy if exists "Customers read own orders" on public.orders;
create policy "Customers read own orders" on public.orders
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Customers place orders" on public.orders;
create policy "Customers place orders" on public.orders
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "Customers read own subscriptions" on public.subscriptions;
create policy "Customers read own subscriptions" on public.subscriptions
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Customers read own transactions" on public.transactions;
create policy "Customers read own transactions" on public.transactions
  for select to authenticated using (user_id = (select auth.uid()));

-- Signed-out visitors get nothing. Signed-in customers: read their rows, insert only the listed columns,
-- no direct update/delete (changes go through the functions below).
revoke all on public.support_tickets, public.ticket_messages, public.orders, public.subscriptions, public.transactions from anon, authenticated;
grant select on public.support_tickets, public.ticket_messages, public.orders, public.subscriptions, public.transactions to authenticated;
grant insert (category, product, subject, message) on public.support_tickets to authenticated;
grant insert (ticket_id, body) on public.ticket_messages to authenticated;
grant insert (item_slug, note) on public.orders to authenticated;

-- ============ Customer self-service functions (called from /account/) ============

-- Cancel an order that hasn't been paid yet.
create or replace function public.cancel_my_order(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.orders set status = 'cancelled'
   where id = p_order and user_id = auth.uid() and status in ('pending', 'awaiting_payment');
  if not found then raise exception 'This order can no longer be cancelled online. Please log a ticket.'; end if;
end $$;

-- Turn auto-renew off (p_renew = false: the plan ends at current_period_end) or back on.
create or replace function public.set_subscription_renewal(p_subscription uuid, p_renew boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.subscriptions set cancel_at_period_end = not p_renew
   where id = p_subscription and user_id = auth.uid() and status in ('trialing', 'active', 'past_due');
  if not found then raise exception 'This subscription can''t be changed online. Please log a ticket.'; end if;
end $$;

-- Close one of your own tickets.
create or replace function public.close_my_ticket(p_ticket uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.support_tickets set status = 'closed' where id = p_ticket and user_id = auth.uid();
  if not found then raise exception 'Ticket not found.'; end if;
end $$;

-- Delete your account. Tickets go; orders, payments and subscriptions stay for tax records but are anonymised,
-- and any running subscription is cancelled.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in.'; end if;
  update public.subscriptions
     set status = 'cancelled', cancelled_at = now(), cancel_at_period_end = true
   where user_id = uid and status in ('trialing', 'active', 'past_due');
  update public.subscriptions set email = null where user_id = uid;
  update public.orders set email = null, note = null where user_id = uid;
  delete from auth.users where id = uid;   -- cascades to tickets/messages; sets user_id null elsewhere
end $$;

revoke execute on function public.cancel_my_order(uuid), public.set_subscription_renewal(uuid, boolean),
  public.close_my_ticket(uuid), public.delete_my_account() from public, anon;
grant execute on function public.cancel_my_order(uuid), public.set_subscription_renewal(uuid, boolean),
  public.close_my_ticket(uuid), public.delete_my_account() to authenticated;
