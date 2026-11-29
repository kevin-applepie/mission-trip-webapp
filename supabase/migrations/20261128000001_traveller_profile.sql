-- Upgrade databases initialized before traveller profiles were added.
alter table public.profiles
  add column if not exists traveller_details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(traveller_details) = 'object' and octet_length(traveller_details::text) <= 65536);
