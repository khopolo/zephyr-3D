-- Edge Function secrets from Vault.
-- Functions read a secret from their environment first (Dashboard → Edge Functions → Secrets) and, if it isn't set
-- there, from Vault through this function. This lets you store e.g. the Resend key in the SQL Editor:
--   select vault.create_secret('re_xxx', 'resend_api_key');
-- Only the service role (used inside Edge Functions) may call it, and only for the names listed here.
create or replace function public.app_secret(p_name text) returns text
language sql stable security definer set search_path = '' as $$
  select decrypted_secret from vault.decrypted_secrets
   where name = p_name and p_name in ('notify_secret', 'resend_api_key')
   limit 1;
$$;
revoke execute on function public.app_secret(text) from public, anon, authenticated;
grant execute on function public.app_secret(text) to service_role;
