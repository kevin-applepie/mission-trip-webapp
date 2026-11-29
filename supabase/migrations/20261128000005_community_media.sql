-- Add photo posts and reels without changing existing trip reviews.
alter table public.posts
  alter column trip_id drop not null,
  alter column rating drop not null,
  add column if not exists format text not null default 'post',
  add column if not exists topic text,
  add column if not exists media_path text,
  add column if not exists media_alt text,
  add column if not exists music text;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.posts'::regclass and conname = 'selah_post_format') then
    alter table public.posts add constraint selah_post_format check (
      format in ('post', 'reel')
      and (rating is null or trip_id is not null)
      and (format <> 'reel' or media_path is not null)
      and (music is null or (format = 'reel' and music in ('quiet-morning', 'open-road', 'steady-hope')))
      and (media_alt is null or (format = 'post' and media_path is not null and length(media_alt) <= 180))
      and (media_path is null or (
        split_part(media_path, '/', 1) = user_id::text
        and media_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|mp4|webm)$'
        and ((format = 'reel' and media_path ~ '\.(mp4|webm)$')
          or (format = 'post' and media_path ~ '\.(jpg|png|webp)$'))
      ))
      and (topic is null or topic in ('construction', 'healthcare', 'translation',
        'education', 'community-development', 'care-ministries'))
    );
  end if;
end $$;

grant insert (format, topic, media_path, media_alt, music),
  update (topic, media_path, media_alt, music) on public.posts to authenticated;
create index if not exists selah_posts_media_path_idx on public.posts (media_path) where media_path is not null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community-media', 'community-media', false, 26214400,
  array['image/jpeg','image/png','image/webp','video/mp4','video/webm'])
on conflict (id) do update
set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists selah_media_upload on storage.objects;
create policy selah_media_upload on storage.objects for insert to authenticated
with check (
  bucket_id = 'community-media'
  and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|mp4|webm)$'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists selah_media_read on storage.objects;
create policy selah_media_read on storage.objects for select to anon, authenticated
using (
  bucket_id = 'community-media'
  and (
    (storage.foldername(name))[1] = (select auth.uid())::text
    or (select public.selah_is_admin())
    or exists (select 1 from public.posts p where p.media_path = storage.objects.name and p.status = 'visible')
  )
);

drop policy if exists selah_media_remove on storage.objects;
create policy selah_media_remove on storage.objects for delete to authenticated
using (
  bucket_id = 'community-media'
  and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.selah_is_admin()))
);
