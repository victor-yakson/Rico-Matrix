-- Winner contact details for the Festival Promo (/festival). Run once in the Supabase SQL editor.
-- One row per wallet. Saved through the API only, after the wallet signs a message showing the details.
create table if not exists public.festival_contacts (
  wallet text primary key check (wallet ~ '^0x[0-9a-f]{40}$'),
  full_name text not null check (char_length(full_name) between 2 and 80),
  phone text not null check (phone ~ '^\+[0-9]{8,15}$'),
  email text not null check (char_length(email) <= 254 and email ~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$'),
  -- when the signed message was issued (ms); an older signed message can never overwrite a newer save
  signed_at bigint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists festival_contacts_phone_idx on public.festival_contacts (phone);
create index if not exists festival_contacts_email_idx on public.festival_contacts (email);

-- Only the server (service role) reads or writes this table. RLS stays on with no policies, and the public
-- roles are also stripped of every privilege so a future policy mistake cannot expose names, phones or emails.
alter table public.festival_contacts enable row level security;
revoke all on public.festival_contacts from anon, authenticated;
