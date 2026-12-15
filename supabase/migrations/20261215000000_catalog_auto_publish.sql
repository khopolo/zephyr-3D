-- Rebuild the website whenever the catalogue changes. Calls the Vercel deploy hook stored in Vault as
-- `deploy_hook_url` (the URL is a secret: anyone who has it can trigger a build). Without it, nothing happens.
-- One call per statement, sent after the change is committed; a failure never blocks the edit itself.
create or replace function public.catalog_publish() returns trigger
language plpgsql security definer set search_path = '' as $$
declare url text;
begin
  begin
    execute 'select decrypted_secret from vault.decrypted_secrets where name = ''deploy_hook_url''' into url;
    if url like 'https://api.vercel.com/v1/integrations/deploy/%' then
      execute 'select net.http_post(url := $1, body := ''{}''::jsonb, timeout_milliseconds := 10000)' using url;
    end if;
  exception when others then
    raise warning 'catalog_publish failed: %', sqlerrm;
  end;
  return null;
end $$;
revoke execute on function public.catalog_publish() from public, anon, authenticated;

drop trigger if exists catalog_items_publish on public.catalog_items;
create trigger catalog_items_publish after insert or update or delete on public.catalog_items
  for each statement execute function public.catalog_publish();
