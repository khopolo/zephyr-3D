-- The delete-account Edge Function checks and cancels subscriptions as the service role,
-- which had no table privileges on the live project.
grant select, update on public.subscriptions to service_role;
