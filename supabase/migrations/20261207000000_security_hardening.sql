-- Security hardening (Zephyr security plan, 2 December 2026).
--
-- 1. Rate limits on what customers can create. Every new order, ticket and
--    ticket reply emails staff (notify_event), so without limits a single
--    signed-up bot could flood the inbox and use up the email allowance.
-- 2. Account deletion only through the delete-account Edge Function, which
--    cancels PayFast subscriptions first. Deleting in the database alone left
--    the PayFast debit running (customers kept being charged after deleting
--    their account, and the next renewal re-activated the subscription).

-- 1. ---------------------------------------------------------------- limits
-- TG_ARGV: [0] max per hour, [1] max per day. Staff/service inserts (no
-- signed-in customer) are never limited.
create or replace function public.enforce_customer_rate_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  per_hour int := tg_argv[0]::int;
  per_day int := tg_argv[1]::int;
  last_hour int;
  last_day int;
  owner_col text := case tg_table_name when 'ticket_messages' then null else 'user_id' end;
begin
  if uid is null then return new; end if;
  if tg_table_name = 'ticket_messages' then
    select count(*) filter (where m.created_at > now() - interval '1 hour'), count(*)
      into last_hour, last_day
      from public.ticket_messages m
      join public.support_tickets t on t.id = m.ticket_id
     where t.user_id = uid and m.author = 'customer' and m.created_at > now() - interval '1 day';
  else
    execute format(
      'select count(*) filter (where created_at > now() - interval ''1 hour''), count(*)
         from public.%I where %I = $1 and created_at > now() - interval ''1 day''', tg_table_name, owner_col)
      into last_hour, last_day using uid;
  end if;
  if last_hour >= per_hour or last_day >= per_day then
    raise exception 'You''ve reached the limit for now (% per hour, % per day). Please try again later, or email info@zephyrconsulting.co.za.',
      per_hour, per_day using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke execute on function public.enforce_customer_rate_limit() from public, anon, authenticated;

drop trigger if exists orders_rate_limit on public.orders;
create trigger orders_rate_limit before insert on public.orders
  for each row execute function public.enforce_customer_rate_limit('10', '30');
drop trigger if exists support_tickets_rate_limit on public.support_tickets;
create trigger support_tickets_rate_limit before insert on public.support_tickets
  for each row execute function public.enforce_customer_rate_limit('5', '15');
drop trigger if exists ticket_messages_rate_limit on public.ticket_messages;
create trigger ticket_messages_rate_limit before insert on public.ticket_messages
  for each row execute function public.enforce_customer_rate_limit('30', '100');

-- 2. ------------------------------------------------------- account deletion
-- Same clean-up as delete_my_account, for a given user, callable only by the
-- service role (the delete-account Edge Function, after cancelling PayFast).
create or replace function public.delete_account(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null then raise exception 'No user.'; end if;
  update public.subscriptions
     set status = 'cancelled', cancelled_at = now(), cancel_at_period_end = true
   where user_id = p_user and status in ('trialing', 'active', 'past_due');
  update public.subscriptions set email = null where user_id = p_user;
  update public.orders set email = null, note = null where user_id = p_user;
  delete from auth.users where id = p_user;   -- cascades to tickets/messages; sets user_id null elsewhere
end $$;
revoke execute on function public.delete_account(uuid) from public, anon, authenticated;
grant execute on function public.delete_account(uuid) to service_role;

-- Customers can no longer delete directly (that skipped PayFast).
revoke execute on function public.delete_my_account() from authenticated;

-- A cancelled subscription must never be re-activated by a late renewal:
-- the payfast-itn function checks this too.
comment on function public.delete_account(uuid) is
  'Deletes a customer account after the delete-account Edge Function has cancelled their PayFast subscriptions.';
