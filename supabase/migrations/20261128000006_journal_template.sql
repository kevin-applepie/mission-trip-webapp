alter table public.journals
  add column if not exists template jsonb
    check (template is null or (
      entry_kind = 'reflection' and jsonb_typeof(template) = 'object'
      and template <> '{}'::jsonb and octet_length(template::text) <= 262144
    ));
