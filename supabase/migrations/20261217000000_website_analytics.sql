-- Website traffic analytics: first-party and cookieless. Spec: Zephyr Control docs, 12-website-analytics.md.
--
-- The Vercel Function at api/v.js receives a beacon from each page view and calls analytics_ingest(). That
-- function hashes the visitor's network address and browser with a random salt that changes every day and is
-- then deleted. It stores the hash and throws the address and browser string away, so the same visitor counts
-- once per day and nobody can link the rows back to a person afterwards. Country, region and city come from
-- Vercel's edge geolocation headers.
--
-- The collector does not hold the service-role key. It calls with the public key plus a dedicated ingest key,
-- which only allows inserting traffic rows. One-time setup, in the SQL editor:
--   select vault.create_secret('<long random string, same as ANALYTICS_INGEST_KEY on Vercel>', 'analytics_ingest_key');

create table public.site_pageview (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  site text not null check (char_length(site) between 1 and 100),
  path text not null check (char_length(path) between 1 and 300),
  referrer_host text check (char_length(referrer_host) <= 255),
  referrer_path text check (char_length(referrer_path) <= 300),
  source_group text not null check (source_group in ('search', 'social', 'direct', 'referral', 'email', 'campaign')),
  utm_source text check (char_length(utm_source) <= 100),
  utm_medium text check (char_length(utm_medium) <= 100),
  utm_campaign text check (char_length(utm_campaign) <= 100),
  country char(2) check (country ~ '^[A-Z]{2}$'),          -- ISO 3166-1 alpha-2
  region text check (region ~ '^[A-Z0-9]{1,3}$'),          -- ISO 3166-2 subdivision, e.g. GP = Gauteng
  city text check (char_length(city) <= 100),
  device_class text not null check (device_class in ('mobile', 'tablet', 'desktop')),
  browser_family text check (char_length(browser_family) <= 30),
  os_family text check (char_length(os_family) <= 30),
  visitor_hash bytea not null                              -- daily-salted; not linkable across days
);

create table public.site_event (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  site text not null check (char_length(site) between 1 and 100),
  name text not null check (name in ('contact_submit', 'app_download')),
  path text not null check (char_length(path) between 1 and 300),
  country char(2) check (country ~ '^[A-Z]{2}$'),
  region text check (region ~ '^[A-Z0-9]{1,3}$'),
  visitor_hash bytea not null
);

-- Only today's salt exists. analytics_ingest() creates it on the first hit of the day and deletes older ones.
create table public.analytics_salt (
  day date primary key,
  salt bytea not null
);

create index site_pageview_occurred_idx on public.site_pageview (occurred_at desc, country);
create index site_pageview_visitor_idx on public.site_pageview (visitor_hash, occurred_at desc);
create index site_event_occurred_idx on public.site_event (occurred_at desc, name);

alter table public.site_pageview enable row level security;
alter table public.site_event enable row level security;
alter table public.analytics_salt enable row level security;
revoke all on public.site_pageview, public.site_event, public.analytics_salt from public, anon, authenticated;
-- Staff and Zephyr Control read through the service role; the salt is never readable outside analytics_ingest().
grant select, delete on public.site_pageview, public.site_event to service_role;
revoke all on public.analytics_salt from service_role;
comment on table public.site_pageview is 'Website page views. No IP addresses or user agents. Written only by analytics_ingest().';
comment on table public.site_event is 'Website goal events (contact form sent, app downloaded). Written only by analytics_ingest().';
comment on table public.analytics_salt is 'Today''s salt for visitor hashes. Older salts are deleted so hashes cannot be linked back to visitors.';

-- p: { kind: 'pageview'|'event', site, path, name?, referrer_host?, referrer_path?, source_group?, utm_source?,
--      utm_medium?, utm_campaign?, country?, region?, city?, device_class?, browser_family?, os_family?, ip, ua }
-- Returns 'ok', 'limited' (rate limit) or 'denied' (wrong key). Bad input raises a check-constraint error.
create or replace function public.analytics_ingest(p_key text, p jsonb)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  expected text;
  today date := (now() at time zone 'Africa/Johannesburg')::date;
  s bytea;
  h bytea;
begin
  select decrypted_secret into expected from vault.decrypted_secrets where name = 'analytics_ingest_key';
  if expected is null or char_length(expected) < 32 or p_key is distinct from expected then
    return 'denied';
  end if;

  -- Today's salt: create it on first use, and delete every older one so yesterday's hashes become unlinkable.
  insert into public.analytics_salt (day, salt)
    values (today, decode(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'hex'))
    on conflict (day) do nothing;
  delete from public.analytics_salt where day <> today;
  select salt into s from public.analytics_salt where day = today;

  h := sha256(s || convert_to(coalesce(p->>'site', '') || '|' || coalesce(p->>'ip', '') || '|' || coalesce(p->>'ua', ''), 'UTF8'));

  -- 60 hits a minute from one visitor is not a person reading pages.
  if (select count(*) from public.site_pageview where visitor_hash = h and occurred_at > now() - interval '1 minute') >= 60 then
    return 'limited';
  end if;

  if p->>'kind' = 'event' then
    insert into public.site_event (site, name, path, country, region, visitor_hash)
    values (p->>'site', p->>'name', p->>'path', p->>'country', p->>'region', h);
  else
    insert into public.site_pageview (site, path, referrer_host, referrer_path, source_group, utm_source, utm_medium,
      utm_campaign, country, region, city, device_class, browser_family, os_family, visitor_hash)
    values (p->>'site', p->>'path', p->>'referrer_host', p->>'referrer_path', coalesce(p->>'source_group', 'direct'),
      p->>'utm_source', p->>'utm_medium', p->>'utm_campaign', p->>'country', p->>'region', p->>'city',
      coalesce(p->>'device_class', 'desktop'), p->>'browser_family', p->>'os_family', h);
  end if;
  return 'ok';
end $$;

revoke all on function public.analytics_ingest(text, jsonb) from public;
grant execute on function public.analytics_ingest(text, jsonb) to anon, service_role;

-- Raw rows are kept 13 months (year-on-year comparison), then deleted.
create or replace function public.purge_site_analytics()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.site_pageview where occurred_at < now() - interval '13 months';
  delete from public.site_event where occurred_at < now() - interval '13 months';
  delete from public.analytics_salt where day < (now() at time zone 'Africa/Johannesburg')::date;
$$;
revoke all on function public.purge_site_analytics() from public;
grant execute on function public.purge_site_analytics() to service_role;

do $$ begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'zephyr-purge-site-analytics';
  perform cron.schedule('zephyr-purge-site-analytics', '30 0 * * *', 'select public.purge_site_analytics()');
exception when others then raise notice 'pg_cron not available: run select public.purge_site_analytics() daily (%)', sqlerrm;
end $$;
