-- The notify Edge Function reads these as the service role to write its emails (read-only).
-- The service role had no table privileges on the live project, so ticket emails were silently skipped.
grant select on public.support_tickets, public.ticket_messages, public.orders to service_role;
