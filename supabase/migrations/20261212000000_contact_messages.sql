-- Messages sent through the website contact form. Written only by the `contact` Edge Function (service role);
-- visitors and customers have no access. Staff read them in the Supabase Table Editor.
create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 1 and 100),
  email text not null check (char_length(email) between 3 and 254),
  topic text not null check (char_length(topic) between 1 and 120),
  message text not null check (char_length(message) between 1 and 5000),
  emailed_at timestamptz,      -- empty: saved, but the email to staff failed
  sender_hash text             -- salted hash used only for rate limiting; cleared after a day
);
create index contact_messages_created_at_idx on public.contact_messages (created_at desc);
alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from public, anon, authenticated;
grant select, insert, update, delete on public.contact_messages to service_role;
comment on table public.contact_messages is 'Website contact form messages. Service role only (RLS on, no policies).';
