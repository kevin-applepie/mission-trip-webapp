-- Distinguish welcome reflections without changing ownership or existing entries.
alter table public.journals
  add column if not exists entry_kind text not null default 'reflection'
    check (entry_kind in ('reflection', 'testimony', 'thanksgiving'));
