// npm run test:db. Applies this project's real migrations to a throwaway Postgres (PGlite) with
// stand-ins for Supabase-only features, then tests the security migration.
import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const DIR = fileURLToPath(new URL("../supabase/migrations/", import.meta.url));
const db = new PGlite();
const q = (sql, params) => db.query(sql, params);

await db.exec(`
  create role anon; create role authenticated; create role service_role bypassrls; create role postgres_admin;
  create schema auth; create schema extensions; create schema net; create schema cron; create schema vault; create schema storage;
  create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.role() returns text language sql stable as $$ select current_setting('request.jwt.claim.role', true) $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  create table net.calls (url text, body jsonb);
  create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds int default 5000) returns bigint
    language sql as $$ insert into net.calls values (url, body); select 1::bigint $$;
  create function cron.schedule(a text, b text, c text) returns bigint language sql as $$ select 1::bigint $$;
  create table vault.secrets (name text, secret text);
  create view vault.decrypted_secrets as select name, secret as decrypted_secret from vault.secrets;
  create function vault.create_secret(s text, n text) returns uuid language sql as $$ insert into vault.secrets values (n, s); select gen_random_uuid() $$;
  grant usage on schema net, vault to service_role, authenticated, anon;
  create table storage.buckets (id text primary key, name text, public boolean default false);
  create table storage.objects (bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated;
  grant select on storage.objects to anon, authenticated;
`);

const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort();
for (const f of files) {
  let sql = fs.readFileSync(DIR + f, "utf8").replace(/create extension[^;]*;/gi, "");
  try {
    await db.exec(sql);
    console.log("applied", f);
  } catch (e) {
    console.log("FAILED", f, "->", e.message);
    process.exit(1);
  }
}

// ---- tests ----
let failures = 0;
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) failures++; };
async function as(uid, role, fn) {
  await db.exec(`set role ${role}`);
  await q(`select set_config('request.jwt.claim.sub', $1, false)`, [uid || ""]);
  try { return await fn(); } finally { await db.exec("reset role"); await q(`select set_config('request.jwt.claim.sub', '', false)`); }
}
const err = async (p) => { try { await p; return null; } catch (e) { return e.message; } };

const u1 = (await q(`insert into auth.users (email) values ('a@test.co.za') returning id`)).rows[0].id;
const u2 = (await q(`insert into auth.users (email) values ('b@test.co.za') returning id`)).rows[0].id;
await q(`insert into public.catalog_items (kind, slug, name, published, access_type, download_path) values
  ('product', 'published-download', 'Published download', true, 'download', 'published.apk'),
  ('product', 'draft-download', 'Draft download', false, 'download', 'draft.apk')`);
await q(`insert into storage.objects (bucket_id, name) values
  ('zephyr-app-downloads', 'SafeSpace.apk'), ('zephyr-app-downloads', 'published.apk'),
  ('zephyr-app-downloads', 'draft.apk'), ('zephyr-app-downloads', 'other.apk')`);
const bucket = (await q("select public from storage.buckets where id = 'zephyr-app-downloads'")).rows[0];
check(bucket && !bucket.public, "app download bucket is private");
const anonDownloads = await as(null, "anon", () => q("select name from storage.objects"));
check(anonDownloads.rows.length === 0, "anonymous users cannot read download objects");
const signedInDownloads = await as(u1, "authenticated", () => q("select name from storage.objects"));
check(signedInDownloads.rows.length === 2 && signedInDownloads.rows.some((r) => r.name === "SafeSpace.apk")
  && signedInDownloads.rows.some((r) => r.name === "published.apk"), "signed-in users can read published app downloads, but not drafts or unrelated files");
const noUserDownloads = await as(null, "authenticated", () => q("select name from storage.objects"));
check(noUserDownloads.rows.length === 0, "a missing user identity cannot read download objects");
await q("update public.catalog_items set published = false where slug = 'published-download'");
const afterUnpublish = await as(u1, "authenticated", () => q("select name from storage.objects"));
check(!afterUnpublish.rows.some((r) => r.name === "published.apk"), "unpublishing a product revokes download access");
const invalidPath = await err(q(`insert into public.catalog_items (kind, slug, name, access_type)
  values ('product', 'invalid-download', 'Invalid download', 'download')`));
check(!!invalidPath, "download products require a valid file name");
const item = (await q(`select c.slug from public.catalog_items c
  where c.published and c.kind = 'product' and c.slug not in ('safespace','shiftmate','cvforge','patrolmate','echolock') limit 1`).catch(async () => ({ rows: [] }))).rows[0]?.slug;
let slug = item;
if (!slug) {
  const cols = (await q(`select column_name from information_schema.columns where table_schema='public' and table_name='catalog_items' and is_nullable='NO' and column_default is null`)).rows.map((r) => r.column_name);
  console.log("catalog_items required columns:", cols.join(", "));
}
if (!slug) { await q("insert into public.catalog_items (kind, slug, name, published) values ($1, $2, $3, true)", ["product", "test-app", "Test app"]); slug = "test-app"; }
console.log("test product:", slug);

// Orders: the website refuses ALL orders since 20261204 (apps are paid in-app);
// the new rate-limit trigger must not change that or break it.
const orderErr = await err(as(u1, "authenticated", () => q("insert into public.orders (item_slug, note) values ($1, 'x')", [slug])));
check(/paid for inside the app/.test(orderErr || ""), `orders: website orders still refused ("${(orderErr || "allowed!").slice(0, 60)}")`);
// Tickets: 5 per hour.
let tErr = null, tickets = 0, ticketId = null;
for (let i = 0; i < 6; i++) {
  const e = await err(as(u1, "authenticated", async () => {
    const r = await q(`insert into public.support_tickets (category, subject, message) values ('technical', $1, 'Something is not working at all') returning id`, ["Subject " + i]);
    ticketId = ticketId || r.rows[0]?.id;
  }));
  if (e) { tErr = e; break; }
  tickets++;
}
check(tickets === 5 && /5 per hour/.test(tErr || ""), `tickets: 5 allowed, 6th refused (${tickets}; "${(tErr || "").slice(0, 60)}")`);
if (!ticketId) ticketId = (await q(`select id from public.support_tickets where user_id = $1 limit 1`, [u1])).rows[0]?.id;

// Ticket replies: 30 per hour.
let mErr = null, msgs = 0;
for (let i = 0; i < 31; i++) {
  const e = await err(as(u1, "authenticated", () => q(`insert into public.ticket_messages (ticket_id, body) values ($1, $2)`, [ticketId, "reply " + i])));
  if (e) { mErr = e; break; }
  msgs++;
}
check(msgs === 30 && /30 per hour/.test(mErr || ""), `ticket replies: 30 allowed, 31st refused (${msgs}; "${(mErr || "").slice(0, 60)}")`);
check(!(await err(q(`insert into public.ticket_messages (ticket_id, body, author) values ($1, 'staff reply', 'staff')`, [ticketId]))), "ticket replies: staff replies are not limited");

// Contact form messages: only the Edge Function (service role) can touch them.
for (const [who, role] of [[null, "anon"], [u1, "authenticated"]]) {
  const rd = await err(as(who, role, () => q("select * from public.contact_messages")));
  const wr = await err(as(who, role, () => q("insert into public.contact_messages (name, email, topic, message) values ('a', 'a@b.co', 't', 'm')")));
  check(/permission denied/i.test(rd || "") && /permission denied/i.test(wr || ""), `contact messages: ${role} cannot read or write`);
}
check(!(await err(as(null, "service_role", () => q("insert into public.contact_messages (name, email, topic, message) values ('a', 'a@b.co', 't', 'm')")))), "contact messages: service role can save");

// Account deletion.
await as(u2, "authenticated", () => q("insert into public.support_tickets (category, subject, message) values ('account', 'Help me', 'Please help with my account')"));
check((await q("select count(*)::int n from public.support_tickets where user_id = $1", [u2])).rows[0].n === 1, "customer 2 has a ticket before deletion");
const directDelete = await err(as(u2, "authenticated", () => q(`select public.delete_my_account()`)));
check(/permission denied/i.test(directDelete || ""), `customers can no longer delete directly ("${(directDelete || "allowed!").slice(0, 60)}")`);
const svcDelete = await err(as(u2, "authenticated", () => q(`select public.delete_account($1)`, [u2])));
check(/permission denied/i.test(svcDelete || ""), "customers cannot call delete_account (service role only)");
const asService = await err(as(null, "service_role", () => q(`select public.delete_account($1)`, [u2])));
check(!asService, `service role deletes the account${asService ? " (" + asService + ")" : ""}`);
check((await q(`select count(*)::int n from auth.users where id = $1`, [u2])).rows[0].n === 0, "the user row is gone");
check((await q("select count(*)::int n from public.support_tickets where user_id = $"+"1", [u2])).rows[0].n === 0, "their tickets are deleted with the account");

// Website analytics: only analytics_ingest() with the right key can write; nobody outside it sees the salt.
const KEY = "k".repeat(40);
await q(`select vault.create_secret($1, 'analytics_ingest_key')`, [KEY]);
const hit = (extra = {}) => ({ kind: "pageview", site: "zephyrconsulting.co.za", path: "/", country: "ZA", region: "GP",
  city: "Johannesburg", device_class: "mobile", source_group: "direct", ip: "41.13.2.9", ua: "Mozilla/5.0 Phone", ...extra });
const ingest = (key, p, role = "anon") => as(null, role, () => q(`select public.analytics_ingest($1, $2::jsonb) r`, [key, JSON.stringify(p)]));
check((await ingest("wrong", hit())).rows[0].r === "denied", "analytics: a wrong ingest key is refused");
check((await ingest(KEY, hit())).rows[0].r === "ok", "analytics: anon with the ingest key records a page view");
for (let i = 0; i < 9; i++) await ingest(KEY, hit({ path: `/p${i}/` }));
const pv = (await q(`select count(*)::int n, count(distinct visitor_hash)::int v from public.site_pageview`)).rows[0];
check(pv.n === 10 && pv.v === 1, `analytics: one visitor, ten pages = 1 visitor and 10 page views (${pv.v}, ${pv.n})`);
await ingest(KEY, hit({ ip: "102.66.1.1" }));
check((await q(`select count(distinct visitor_hash)::int v from public.site_pageview`)).rows[0].v === 2, "analytics: a second visitor gets a different hash");
const cols = (await q(`select column_name from information_schema.columns where table_schema = 'public' and table_name in ('site_pageview', 'site_event')`)).rows.map((r) => r.column_name);
check(!cols.some((c) => /^(ip|ip_address|user_agent|ua)$/.test(c)), "analytics: no column holds an IP address or user agent");
check((await ingest(KEY, { ...hit(), kind: "event", name: "contact_submit", path: "/contact/" })).rows[0].r === "ok", "analytics: goal events are recorded");
check(/check constraint/i.test((await err(ingest(KEY, { ...hit(), kind: "event", name: "nope" }))) || ""), "analytics: unknown event names are rejected");
check(/check constraint|too long/i.test((await err(ingest(KEY, hit({ country: "South Africa" })))) || ""),"analytics: country must be an ISO code");
for (const role of ["anon", "authenticated"]) {
  const rd = await err(as(u1, role, () => q("select * from public.site_pageview")));
  const wr = await err(as(u1, role, () => q("insert into public.site_pageview (site, path, source_group, device_class, visitor_hash) values ('s', '/', 'direct', 'mobile', '\\x00')")));
  const salt = await err(as(u1, role, () => q("select * from public.analytics_salt")));
  check([rd, wr, salt].every((m) => /permission denied/i.test(m || "")), `analytics: ${role} cannot read, write directly, or see the salt`);
}
check(/permission denied/i.test((await err(as(null, "service_role", () => q("select * from public.analytics_salt")))) || ""), "analytics: even the service role cannot read the salt");
check(!(await err(as(null, "service_role", () => q("select count(*) from public.site_pageview")))), "analytics: service role (staff, Zephyr Control) can read traffic");
await q(`update public.analytics_salt set day = day - 1`); // pretend midnight passed
const before = (await q(`select visitor_hash from public.site_pageview order by id limit 1`)).rows[0].visitor_hash;
await ingest(KEY, hit());
const after = (await q(`select visitor_hash from public.site_pageview order by id desc limit 1`)).rows[0].visitor_hash;
check(Buffer.compare(Buffer.from(before), Buffer.from(after)) !== 0, "analytics: the same visitor gets a new, unlinkable hash the next day");
check((await q(`select count(*)::int n from public.analytics_salt`)).rows[0].n === 1, "analytics: yesterday's salt is deleted");
await q(`update public.site_pageview set occurred_at = now() - interval '14 months' where path = '/p0/'`);
await q(`select public.purge_site_analytics()`);
check((await q(`select count(*)::int n from public.site_pageview where path = '/p0/'`)).rows[0].n === 0, "analytics: rows older than 13 months are purged");
await q(`delete from public.site_pageview`);
for (let i = 0; i < 61; i++) await ingest(KEY, hit({ ip: "6.6.6.6" }));
check((await q(`select count(*)::int n from public.site_pageview`)).rows[0].n === 60, "analytics: one visitor is capped at 60 hits a minute");

// Traffic report (Zephyr Control): known data in, hand-worked numbers out.
await db.exec(`delete from public.site_pageview; delete from public.site_event`);
const T0 = "2026-12-10 08:00:00+02";
const pvRow = (hash, minutes, path, extra = {}) => q(
  `insert into public.site_pageview (occurred_at, site, path, source_group, device_class, country, region, city, referrer_host, visitor_hash)
   values ($1::timestamptz + make_interval(mins => $2), 'zephyrconsulting.co.za', $3, $4, $5, $6, $7, $8, $9, decode($10, 'hex'))`,
  [T0, minutes, path, extra.source ?? "direct", extra.device ?? "mobile", extra.country ?? "ZA", extra.region ?? "GP",
   extra.city ?? "Johannesburg", extra.ref ?? null, hash]);
// Visitor aa: 3 pages in one visit (0, 5, 10 min), then a second visit 2 hours later (1 page). Gauteng, via Google.
await pvRow("aa", 0, "/", { source: "search", ref: "google.com" }); await pvRow("aa", 5, "/products/"); await pvRow("aa", 10, "/contact/");
await pvRow("aa", 130, "/");
// Visitor bb: 1 page, Western Cape, desktop. Visitor cc: Kenya, 1 page. Visitor dd: Kenya, 2 pages 1 minute apart.
await pvRow("bb", 20, "/about/", { region: "WC", city: "Cape Town", device: "desktop" });
await pvRow("cc", 30, "/", { country: "KE", region: "30", city: "Nairobi" });
await pvRow("dd", 40, "/", { country: "KE", region: "30", city: "Nairobi" }); await pvRow("dd", 41, "/products/", { country: "KE", region: "30", city: "Nairobi" });
// Previous period (the day before): one ZA visitor.
await pvRow("ee", -24 * 60, "/");
await q(`insert into public.site_event (occurred_at, site, name, path, country, region, visitor_hash)
         values ($1, 'zephyrconsulting.co.za', 'contact_submit', '/contact/', 'ZA', 'GP', decode('aa', 'hex'))`, [T0]);

const report = async (country = null, role = "service_role") => (await as(null, role, () =>
  q(`select public.analytics_report('2026-12-10 00:00+02', '2026-12-11 00:00+02', $1) r`, [country]))).rows[0].r;
const r = await report();
check(r.totals.visitors === 4 && r.totals.pageviews === 8, `report: 4 visitors, 8 page views (${r.totals.visitors}, ${r.totals.pageviews})`);
check(r.totals.visits === 5, `report: a 2-hour gap starts a new visit, so 5 visits (${r.totals.visits})`);
check(Number(r.totals.bounce_rate) === 0.6, `report: 3 of 5 visits are one page, bounce rate 0.6 (${r.totals.bounce_rate})`);
check(Number(r.totals.avg_visit_seconds) === 132, `report: average visit length (600s + 60s + 0s×3) / 5 = 132s (${r.totals.avg_visit_seconds})`);
check(r.previous.visitors === 1, `report: previous period has 1 visitor (${r.previous.visitors})`);
check(r.range.bucket === "hour" && r.series.length === 24, `report: a one-day range is shown hour by hour (${r.series.length} buckets)`);
check(r.series.reduce((s, b) => s + b.pageviews, 0) === 8, "report: the hourly series adds up to all page views");
const za = r.countries.find((c) => c.country === "ZA"), ke = r.countries.find((c) => c.country === "KE");
check(r.countries[0].country === "ZA" && za.visitors === 2 && ke.visitors === 2 && za.previous_visitors === 1, "report: countries with visitors and the previous period");
check(za.converted_visitors === 1 && ke.converted_visitors === 0, "report: conversions by country");
check(r.home_split.home === 2 && r.home_split.rest === 2, "report: South Africa vs rest of world");
check(r.regions.country === "ZA" && r.regions.rows.map((x) => x.region).join() === "GP,WC", "report: SA provinces by default");
check(r.regions.cities.every((c) => c.city === "Other"), "report: cities with fewer than 5 visitors are shown as Other");
check(r.pages[0].path === "/" && r.pages[0].visitors === 3, "report: top page is / with 3 visitors");
check(r.sources.find((s) => s.source === "search")?.visits === 1 && r.referrers[0].host === "google.com", "report: sources and referrers come from each visit's first page");
check(r.entry_pages[0].path === "/" && r.exit_pages.some((p) => p.path === "/contact/"), "report: entry and exit pages");
check(r.devices.find((d) => d.device === "desktop")?.visitors === 1, "report: device split");
check(r.goals[0].name === "contact_submit" && r.goals[0].visitors === 1, "report: goal events");
const k = await report("KE");
check(k.totals.visitors === 2 && k.regions.country === "KE" && k.regions.rows[0].region === "30" && k.home_split === null, "report: drilling into Kenya filters everything to Kenya");
for (const role of ["anon", "authenticated"]) {
  check(/permission denied/i.test((await err(report(null, role))) || ""), `report: ${role} cannot run the traffic report`);
}
check(/400 days/.test((await err(as(null, "service_role", () => q(`select public.analytics_report(now() - interval '2 years', now())`)))) || ""), "report: ranges over 400 days are refused");
check(/ISO code/.test((await err(report("Kenya"))) || ""), "report: country filter must be an ISO code");

console.log(failures ? `\n${failures} FAILURE(S)` : "\nall database checks passed");
process.exit(failures ? 1 : 0);
