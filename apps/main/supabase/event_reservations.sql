-- Reservations for the Abuja gala (/event). Run once in the Supabase SQL editor.
create table if not exists public.event_reservations (
  id bigint generated always as identity primary key,
  code text not null unique,
  full_name text not null,
  phone text not null unique,
  state text not null,
  lga text not null,
  created_at timestamptz not null default now()
);

-- Only the server (service role) reads or writes this table.
alter table public.event_reservations enable row level security;
