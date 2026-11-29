-- Security advisor clean-up.
-- * Trigger functions are never meant to be called over the API: remove EXECUTE from the API roles.
-- * pg_net belongs in the `extensions` schema, not `public` (its functions live in `net` either way,
--   so notify_event() keeps working unchanged).
revoke execute on function public.accounts_before_insert(), public.ticket_messages_after_insert(),
  public.ticket_messages_before_insert(), public.accounts_touch(), public.catalog_items_touch(),
  public.transactions_before_insert() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension e join pg_namespace n on n.oid = e.extnamespace
              where e.extname = 'pg_net' and n.nspname = 'public') then
    drop extension pg_net;
    create extension pg_net with schema extensions;
  end if;
exception when others then raise notice 'Could not move pg_net: %', sqlerrm;
end $$;
