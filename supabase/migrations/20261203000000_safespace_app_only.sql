-- SafeSpace is downloaded from its product page and subscribed to INSIDE the Android app
-- (14-day free trial, then R25/month through the app's own PayFast subscription).
-- The website must never sell it, so:
--   1. its website plan is switched off (the checkout shows no SafeSpace plan),
--   2. orders for SafeSpace are refused by the database,
--   3. the catalogue row gets the correct wording (no "scheduled check-ins": the app has no such feature).
-- The website also overrides these fields from src/data/safespace.ts, so the pages stay correct even
-- before this migration is applied.

-- 1. No website plan for SafeSpace.
update public.product_plans set active = false where item_slug = 'safespace';

-- 2. Refuse SafeSpace orders (old links, scripts or direct API calls).
create or replace function public.refuse_app_only_orders() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.item_slug = 'safespace' then
    raise exception 'SafeSpace is subscribed to inside the app, not through the website.' using errcode = '23514';
  end if;
  return new;
end $$;

drop trigger if exists orders_refuse_app_only on public.orders;
create trigger orders_refuse_app_only before insert on public.orders
  for each row execute function public.refuse_app_only_orders();

-- 3. Correct catalogue wording.
update public.catalog_items set
  tagline     = 'One press. Five seconds. Your trusted contacts are alerted.',
  description = 'A personal safety app for Android, built for South Africa. Press the panic button – or press Volume-Up three times, even with the screen off – and after a five-second countdown your trusted contacts receive an SMS with a private link to follow your live location.

Download it free from this page. Every feature is unlocked for 14 days, then R25 a month, paid securely inside the app. The panic button, live tracking and one emergency contact keep working even without a subscription.',
  features    = array['Panic button and Volume-Up shortcut', 'Live location link for your trusted contacts', 'Nearby police, hospitals and clinics']::text[],
  price_label = 'Free 14-day trial · then R25/month',
  cta_label   = 'Download SafeSpace',
  cta_url     = null
where kind = 'product' and slug = 'safespace';
