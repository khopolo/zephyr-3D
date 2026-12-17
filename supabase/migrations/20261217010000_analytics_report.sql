-- Website traffic report for the Zephyr Control dashboard (Website → Traffic). Read-only; service role only.
-- Spec: Zephyr Control docs, 12-website-analytics.md §5.
--
-- analytics_report(from, to, country) returns everything the Traffic view shows, worked out in the database so the
-- dashboard never downloads raw rows. A "visit" is a run of page views by one visitor hash with no gap over 30 minutes.
-- Visitor hashes change every day, so "visitors" over several days is the sum of daily unique visitors.

-- Totals for one window; used for the selected period and the one before it.
create or replace function public.analytics_totals(p_from timestamptz, p_to timestamptz, p_country text default null)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with pv as (
    select visitor_hash, occurred_at
    from public.site_pageview
    where occurred_at >= p_from and occurred_at < p_to and (p_country is null or country = p_country)
  ), marked as (
    select visitor_hash, occurred_at,
      case when occurred_at - lag(occurred_at) over w > interval '30 minutes' or lag(occurred_at) over w is null then 1 else 0 end as starts
    from pv window w as (partition by visitor_hash order by occurred_at)
  ), numbered as (
    select visitor_hash, occurred_at, sum(starts) over (partition by visitor_hash order by occurred_at rows unbounded preceding) as n
    from marked
  ), visits as (
    select count(*) as pages, extract(epoch from max(occurred_at) - min(occurred_at)) as secs
    from numbered group by visitor_hash, n
  )
  select jsonb_build_object(
    'visitors', (select count(distinct visitor_hash) from pv),
    'pageviews', (select count(*) from pv),
    'visits', (select count(*) from visits),
    'bounce_rate', (select round(avg(case when pages = 1 then 1.0 else 0.0 end), 4) from visits),
    'avg_visit_seconds', (select round(avg(secs)) from visits),
    'pages_per_visit', (select round(avg(pages), 2) from visits)
  );
$$;

create or replace function public.analytics_report(
  p_from timestamptz,
  p_to timestamptz,
  p_country text default null,
  p_tz text default 'Africa/Johannesburg'
)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  span interval := p_to - p_from;
  bucket text := case when p_to - p_from <= interval '2 days' then 'hour' else 'day' end;
  region_country text := coalesce(p_country, 'ZA');
  result jsonb;
begin
  if p_from >= p_to then raise exception 'analytics_report: from must be before to'; end if;
  if span > interval '400 days' then raise exception 'analytics_report: range is limited to 400 days'; end if;
  if p_country is not null and p_country !~ '^[A-Z]{2}$' then raise exception 'analytics_report: country must be an ISO code'; end if;

  with pv as (
    select * from public.site_pageview
    where occurred_at >= p_from and occurred_at < p_to and (p_country is null or country = p_country)
  ), prev as (
    select country, visitor_hash from public.site_pageview
    where occurred_at >= p_from - span and occurred_at < p_from and (p_country is null or country = p_country)
  ), ev as (
    select * from public.site_event
    where occurred_at >= p_from and occurred_at < p_to and (p_country is null or country = p_country)
  ), marked as (
    select pv.*, case when occurred_at - lag(occurred_at) over w > interval '30 minutes' or lag(occurred_at) over w is null then 1 else 0 end as starts
    from pv window w as (partition by visitor_hash order by occurred_at)
  ), numbered as (
    select marked.*, sum(starts) over (partition by visitor_hash order by occurred_at rows unbounded preceding) as n
    from marked
  ), visits as (
    select visitor_hash, n,
      (array_agg(path order by occurred_at))[1] as entry_path,
      (array_agg(path order by occurred_at desc))[1] as exit_path,
      (array_agg(source_group order by occurred_at))[1] as source_group,
      (array_agg(referrer_host order by occurred_at))[1] as referrer_host,
      (array_agg(utm_source order by occurred_at))[1] as utm_source,
      (array_agg(utm_medium order by occurred_at))[1] as utm_medium,
      (array_agg(utm_campaign order by occurred_at))[1] as utm_campaign
    from numbered group by visitor_hash, n
  ), buckets as (
    select generate_series(
      date_trunc(bucket, p_from at time zone p_tz),
      date_trunc(bucket, (p_to - interval '1 microsecond') at time zone p_tz),
      ('1 ' || bucket)::interval
    ) as t
  ), series as (
    select b.t, count(distinct pv.visitor_hash) as visitors, count(pv.id) as pageviews
    from buckets b
    left join pv on date_trunc(bucket, pv.occurred_at at time zone p_tz) = b.t
    group by b.t
  ), countries as (
    select country, count(distinct visitor_hash) as visitors, count(*) as pageviews
    from pv where country is not null group by country
  ), prev_countries as (
    select country, count(distinct visitor_hash) as visitors from prev where country is not null group by country
  ), converters as (
    select country, count(distinct visitor_hash) as visitors from ev where country is not null group by country
  ), regions as (
    select region, count(distinct visitor_hash) as visitors, count(*) as pageviews
    from public.site_pageview
    where occurred_at >= p_from and occurred_at < p_to and country = region_country and region is not null
    group by region
  ), cities_raw as (
    select city, count(distinct visitor_hash) as visitors
    from public.site_pageview
    where occurred_at >= p_from and occurred_at < p_to and country = region_country and city is not null
    group by city
  ), cities as (
    -- Small-number suppression: a city with fewer than 5 visitors could identify someone.
    select case when visitors >= 5 then city else 'Other' end as city, sum(visitors) as visitors
    from cities_raw group by 1
  )
  select jsonb_build_object(
    'range', jsonb_build_object('from', p_from, 'to', p_to, 'country', p_country, 'bucket', bucket, 'tz', p_tz),
    'totals', public.analytics_totals(p_from, p_to, p_country),
    'previous', public.analytics_totals(p_from - span, p_from, p_country),
    'live_visitors', (select count(distinct visitor_hash) from public.site_pageview
                      where occurred_at > now() - interval '5 minutes' and (p_country is null or country = p_country)),
    'series', coalesce((select jsonb_agg(jsonb_build_object('t', t, 'visitors', visitors, 'pageviews', pageviews) order by t) from series), '[]'),
    'countries', coalesce((select jsonb_agg(jsonb_build_object(
        'country', c.country, 'visitors', c.visitors, 'pageviews', c.pageviews,
        'previous_visitors', coalesce(p.visitors, 0), 'converted_visitors', coalesce(v.visitors, 0))
        order by c.visitors desc, c.pageviews desc, c.country)
      from countries c left join prev_countries p using (country) left join converters v using (country)), '[]'),
    'home_split', case when p_country is null then jsonb_build_object(
        'home', (select count(distinct visitor_hash) from pv where country = 'ZA'),
        'rest', (select count(distinct visitor_hash) from pv where country is distinct from 'ZA')) end,
    'regions', jsonb_build_object('country', region_country,
      'rows', coalesce((select jsonb_agg(jsonb_build_object('region', region, 'visitors', visitors, 'pageviews', pageviews)
        order by visitors desc, region) from regions), '[]'),
      'cities', coalesce((select jsonb_agg(jsonb_build_object('city', city, 'visitors', visitors)
        order by (city = 'Other'), visitors desc, city) from (select * from cities order by (city = 'Other'), visitors desc limit 10) x), '[]')),
    'pages', coalesce((select jsonb_agg(x order by (x->>'visitors')::int desc, x->>'path') from (
        select jsonb_build_object('path', path, 'visitors', count(distinct visitor_hash), 'pageviews', count(*)) as x
        from pv group by path order by count(distinct visitor_hash) desc, path limit 20) s), '[]'),
    'entry_pages', coalesce((select jsonb_agg(x order by (x->>'visits')::int desc) from (
        select jsonb_build_object('path', entry_path, 'visits', count(*)) as x
        from visits group by entry_path order by count(*) desc, entry_path limit 10) s), '[]'),
    'exit_pages', coalesce((select jsonb_agg(x order by (x->>'visits')::int desc) from (
        select jsonb_build_object('path', exit_path, 'visits', count(*)) as x
        from visits group by exit_path order by count(*) desc, exit_path limit 10) s), '[]'),
    'sources', coalesce((select jsonb_agg(x order by (x->>'visits')::int desc) from (
        select jsonb_build_object('source', source_group, 'visits', count(*)) as x
        from visits group by source_group) s), '[]'),
    'referrers', coalesce((select jsonb_agg(x order by (x->>'visits')::int desc) from (
        select jsonb_build_object('host', referrer_host, 'visits', count(*)) as x
        from visits where referrer_host is not null group by referrer_host order by count(*) desc, referrer_host limit 15) s), '[]'),
    'campaigns', coalesce((select jsonb_agg(x order by (x->>'visits')::int desc) from (
        select jsonb_build_object('source', utm_source, 'medium', utm_medium, 'campaign', utm_campaign, 'visits', count(*)) as x
        from visits where coalesce(utm_source, utm_campaign) is not null
        group by utm_source, utm_medium, utm_campaign order by count(*) desc limit 15) s), '[]'),
    'devices', coalesce((select jsonb_agg(x order by (x->>'visitors')::int desc) from (
        select jsonb_build_object('device', device_class, 'visitors', count(distinct visitor_hash)) as x
        from pv group by device_class) s), '[]'),
    'browsers', coalesce((select jsonb_agg(x order by (x->>'visitors')::int desc) from (
        select jsonb_build_object('name', browser_family, 'visitors', count(distinct visitor_hash)) as x
        from pv where browser_family is not null group by browser_family) s), '[]'),
    'os', coalesce((select jsonb_agg(x order by (x->>'visitors')::int desc) from (
        select jsonb_build_object('name', os_family, 'visitors', count(distinct visitor_hash)) as x
        from pv where os_family is not null group by os_family) s), '[]'),
    'goals', coalesce((select jsonb_agg(x order by x->>'name') from (
        select jsonb_build_object('name', name, 'events', count(*), 'visitors', count(distinct visitor_hash)) as x
        from ev group by name) s), '[]'),
    'goal_pages', coalesce((select jsonb_agg(x order by (x->>'events')::int desc) from (
        select jsonb_build_object('name', name, 'path', path, 'events', count(*)) as x
        from ev group by name, path order by count(*) desc limit 20) s), '[]')
  ) into result;
  return result;
end $$;

revoke all on function public.analytics_totals(timestamptz, timestamptz, text) from public, anon, authenticated;
revoke all on function public.analytics_report(timestamptz, timestamptz, text, text) from public, anon, authenticated;
grant execute on function public.analytics_totals(timestamptz, timestamptz, text) to service_role;
grant execute on function public.analytics_report(timestamptz, timestamptz, text, text) to service_role;
comment on function public.analytics_report(timestamptz, timestamptz, text, text) is
  'Website traffic report for Zephyr Control (Website → Traffic). Service role only.';
