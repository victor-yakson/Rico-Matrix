-- Lead capture, referral attribution and closing pipeline (/join, /prospect, the dashboard prompt, admin "Leads").
-- Run once in the Supabase SQL editor. Everything is read and written by the server only (service role).

create table if not exists public.closers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 80),
  telegram_chat_id text check (telegram_chat_id is null or char_length(telegram_chat_id) <= 40),
  whatsapp text check (whatsapp is null or whatsapp ~ '^\+[0-9]{8,15}$'),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- the profile (every field is required, so a row is always a complete profile)
  full_name text not null check (char_length(full_name) between 2 and 80),
  phone text not null unique check (phone ~ '^\+[0-9]{8,15}$'),
  email text not null unique check (char_length(email) <= 254 and email = lower(email)),
  country text not null check (country ~ '^[A-Z]{2}$'),
  state_city text not null check (char_length(state_city) between 2 and 120),
  age_bracket text not null check (age_bracket in ('18-24','25-34','35-44','45-54','55+')),
  heard_from text check (heard_from in ('seminar','whatsapp','facebook_ad','leader_referral','telegram','other')),

  -- where it came from
  origin text not null default 'gate' check (origin in ('gate','member','profile','manual')),
  src text check (src is null or src ~ '^[a-z0-9_-]{1,24}$'),
  submitted_by text check (submitted_by is null or submitted_by ~ '^0x[0-9a-f]{40}$'),
  how_they_know text check (how_they_know is null or char_length(how_they_know) <= 200),
  notes text check (notes is null or char_length(notes) <= 1000),

  -- who gets the credit, locked for 30 days from the moment it was set
  referrer_wallet text check (referrer_wallet is null or referrer_wallet ~ '^0x[0-9a-f]{40}$'),
  referrer_license_id integer,
  referrer_set_at timestamptz,
  referrer_locked_until timestamptz,

  -- the wallet that proved ownership of this profile, and what the chain says about it
  wallet text unique check (wallet is null or wallet ~ '^0x[0-9a-f]{40}$'),
  license_id integer,
  highest_package integer check (highest_package is null or highest_package between 0 and 12),
  converted_at timestamptz,
  chain_synced_at timestamptz,

  -- the pipeline
  status text not null default 'new_lead' check (status in ('new_lead','contacted','qualified','onboarding','converted','lost')),
  quality text not null default 'unrated' check (quality in ('unrated','hot','warm','cold')),
  closer_id uuid references public.closers(id) on delete set null,
  last_contact_at timestamptz,

  consent_at timestamptz not null default now(),
  signed_at bigint
);

create index if not exists leads_created_idx on public.leads (created_at desc);
create index if not exists leads_status_idx on public.leads (status);
create index if not exists leads_referrer_idx on public.leads (referrer_wallet);
create index if not exists leads_closer_idx on public.leads (closer_id);
create index if not exists leads_src_idx on public.leads (src);

create table if not exists public.lead_events (
  id bigint generated always as identity primary key,
  lead_id uuid not null references public.leads(id) on delete cascade,
  at timestamptz not null default now(),
  type text not null check (char_length(type) <= 40),
  actor text check (actor is null or char_length(actor) <= 60),
  data jsonb
);
create index if not exists lead_events_lead_idx on public.lead_events (lead_id, at desc);

-- Only the server (service role) touches these tables. RLS stays on with no policies, and the public roles are also
-- stripped of every privilege so a future policy mistake cannot expose names, phone numbers or emails.
alter table public.closers enable row level security;
alter table public.leads enable row level security;
alter table public.lead_events enable row level security;
revoke all on public.closers from anon, authenticated;
revoke all on public.leads from anon, authenticated;
revoke all on public.lead_events from anon, authenticated;
