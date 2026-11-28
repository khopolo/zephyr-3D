-- Zephyr Consulting catalogue: products and services shown on the website.
-- Add or edit rows in the Supabase Table Editor; set `published = true` to put an item live.
-- The website reads ONLY published rows, with the public (anon/publishable) key, protected by RLS below.

create table if not exists public.catalog_items (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind in ('product', 'service')),   -- decides: /products/... or /services/...
  slug         text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'), -- URL part, e.g. 'shiftmate' -> /products/shiftmate
  name         text not null,
  tagline      text,                    -- one line under the name (cards + detail page)
  description  text,                    -- detail page body; blank lines start new paragraphs
  features     text[] not null default '{}',
  price_label  text,                    -- free text, e.g. 'R15 once-off' or 'From R39.99/month'
  category     text,                    -- groups items, e.g. 'App', 'Game', 'IT Services', 'Business Solutions'
  icon         text,                    -- built-in icon key (see README); ignored when image_url is set
  image_url    text,                    -- optional picture (e.g. a Supabase Storage public URL)
  accent       text not null default 'gold' check (accent in ('gold', 'amber', 'violet')),
  cta_label    text,                    -- button text on the detail page, e.g. 'Get it on Google Play'
  cta_url      text,                    -- button link; leave empty to send people to the contact form
  featured     boolean not null default false,  -- show on the home page
  sort_order   integer not null default 100,    -- lower comes first
  published    boolean not null default false,  -- only published items appear on the website
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (kind, slug)
);

comment on table public.catalog_items is 'Products and services published on zephyrconsulting.co.za';

create index if not exists catalog_items_published_idx on public.catalog_items (published, kind, sort_order);

-- Keep updated_at current.
create or replace function public.catalog_items_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists catalog_items_touch on public.catalog_items;
create trigger catalog_items_touch before update on public.catalog_items
  for each row execute function public.catalog_items_touch();

-- Row Level Security: the public can read published rows only. Nobody can write with the public key;
-- edits happen in the Supabase dashboard (which bypasses RLS) or later via an authenticated admin.
alter table public.catalog_items enable row level security;

drop policy if exists "Public can read published catalog items" on public.catalog_items;
create policy "Public can read published catalog items"
  on public.catalog_items for select
  to anon, authenticated
  using (published = true);

grant select on public.catalog_items to anon, authenticated;
