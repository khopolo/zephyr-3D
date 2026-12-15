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

console.log(failures ? `\n${failures} FAILURE(S)` : "\nall database checks passed");
process.exit(failures ? 1 : 0);
