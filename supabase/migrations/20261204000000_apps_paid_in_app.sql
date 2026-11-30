-- Every app takes payment INSIDE the app. Nothing is sold through the website, which no longer has a checkout.
-- (Owner's decision, 30 November 2026.) This:
--   1. switches off every website plan (CVForge, ShiftMate Pro, SafeSpace),
--   2. makes the database refuse any new website order (old links, scripts or direct API calls),
--   3. adds PatrolMate SA to the catalogue and sets ECHOLOCK's price wording (free to play on the website).
-- The orders, transactions and subscriptions tables are kept (empty at the time of writing) so past records,
-- if any, stay readable. The website reads how each app is reached from src/data/apps.ts.

-- 1. No website plans.
update public.product_plans set active = false where active;

-- 2. Refuse all website orders. Replaces the SafeSpace-only rule from 20261203000000_safespace_app_only.sql.
create or replace function public.refuse_app_only_orders() returns trigger
language plpgsql set search_path = public as $$
begin
  raise exception 'Zephyr Consulting apps are paid for inside the app, not through the website.' using errcode = '23514';
end $$;

drop trigger if exists orders_refuse_app_only on public.orders;
create trigger orders_refuse_app_only before insert on public.orders
  for each row execute function public.refuse_app_only_orders();

-- 3. Catalogue.
insert into public.catalog_items (kind, slug, name, tagline, description, features, price_label, category, icon, accent, featured, sort_order, published)
values (
  'product', 'patrolmate', 'PatrolMate SA', 'Prove every patrol to your clients.',
  'Patrol verification for South African security firms. Guards scan QR checkpoints on their phones, recording the time and GPS location, and each of your clients automatically receives a daily patrol report.

Supervisors are alerted when a patrol is missed, guards have a panic button, and shifts are clocked in and out on site. One plan: R249 per site per month with unlimited guards, and your first site is free for 30 days. Billing is handled inside the app.',
  array['QR checkpoint scans with time and GPS', 'Missed-patrol and panic alerts', 'Daily patrol report for each client']::text[],
  'R249 per site per month · first site free for 30 days', 'Business Software', 'shield-star', 'gold', true, 25, true
)
on conflict (kind, slug) do nothing;

update public.catalog_items set price_label = 'Free to play', cta_label = null, cta_url = null
where kind = 'product' and slug = 'echolock';
