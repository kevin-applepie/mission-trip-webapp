-- Private journal attachments and user-named sections.
alter table public.journals
  add column if not exists photos jsonb not null default '[]'::jsonb
    check (jsonb_typeof(photos) = 'array'
      and jsonb_array_length(photos) <= 6 and octet_length(photos::text) <= 8192),
  add column if not exists custom_sections jsonb not null default '[]'::jsonb
    check (jsonb_typeof(custom_sections) = 'array'
      and jsonb_array_length(custom_sections) <= 12 and octet_length(custom_sections::text) <= 262144);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('journal-photos', 'journal-photos', false, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update
set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists selah_journal_photo_upload on storage.objects;
create policy selah_journal_photo_upload on storage.objects for insert to authenticated
with check (
  bucket_id = 'journal-photos'
  and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists selah_journal_photo_read on storage.objects;
create policy selah_journal_photo_read on storage.objects for select to authenticated
using (bucket_id = 'journal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists selah_journal_photo_remove on storage.objects;
create policy selah_journal_photo_remove on storage.objects for delete to authenticated
using (bucket_id = 'journal-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
