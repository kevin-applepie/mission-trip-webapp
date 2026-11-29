-- Run once in the SQL Editor of a new Supabase project.
begin;

create table public.mission_trips (
  id text primary key, city text not null, country text not null, title text not null,
  mission_type text not null, start_date date not null, end_date date not null,
  price integer not null check (price >= 0), family_friendly boolean not null,
  description text not null, image text not null,
  check (end_date >= start_date)
);

create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  country text not null check (length(country) <= 100),
  interests text not null check (length(interests) <= 500),
  budget integer check (budget >= 0),
  traveller_details jsonb not null default '{}'::jsonb
    check (jsonb_typeof(traveller_details) = 'object' and octet_length(traveller_details::text) <= 65536)
);

create table public.family_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 100),
  relationship text not null check (length(trim(relationship)) between 1 and 60),
  unique (id, user_id)
);

create table public.trip_selections (
  user_id uuid not null references auth.users on delete cascade,
  trip_id text not null references public.mission_trips,
  created_at timestamptz not null default now(),
  primary key (user_id, trip_id)
);

create table public.trip_participants (
  user_id uuid not null, trip_id text not null, member_id uuid not null,
  primary key (user_id, trip_id, member_id),
  foreign key (user_id, trip_id) references public.trip_selections on delete cascade,
  foreign key (member_id, user_id) references public.family_members (id, user_id) on delete cascade
);

create table public.journals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  trip_id text references public.mission_trips,
  title text not null check (length(trim(title)) between 1 and 120),
  body text not null check (length(trim(body)) between 1 and 10000),
  created_at timestamptz not null default now()
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  trip_id text not null references public.mission_trips,
  author text not null check (length(trim(author)) between 1 and 100),
  title text not null check (length(trim(title)) between 1 and 120),
  body text not null check (length(trim(body)) between 1 and 5000),
  rating integer not null check (rating between 1 and 5),
  status text not null default 'visible' check (status in ('visible','hidden','archived')),
  created_at timestamptz not null default now()
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users on delete cascade,
  post_id uuid not null references public.posts on delete cascade,
  author text not null check (length(trim(author)) between 1 and 100),
  body text not null check (length(trim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);

create table public.prayers (
  user_id uuid not null references auth.users on delete cascade,
  post_id uuid not null references public.posts on delete cascade,
  primary key (post_id, user_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid references public.posts on delete set null,
  user_id uuid references auth.users on delete set null,
  reason text not null check (length(trim(reason)) between 1 and 1000),
  status text not null default 'open' check (status in ('open','dismissed','hidden','archived','deleted')),
  created_at timestamptz not null default now()
);

create index family_owner_idx on public.family_members (user_id);
create index participants_member_idx on public.trip_participants (member_id, user_id);
create index journals_owner_idx on public.journals (user_id, created_at desc);
create index posts_feed_idx on public.posts (status, created_at desc);
create index posts_owner_idx on public.posts (user_id);
create index comments_post_idx on public.comments (post_id, created_at);
create index comments_owner_idx on public.comments (user_id);
create index prayers_owner_idx on public.prayers (user_id);
create index reports_post_idx on public.reports (post_id);
create index reports_queue_idx on public.reports (status, created_at desc);

create function public.selah_is_admin() returns boolean language sql stable
set search_path = '' as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'selah_role' = 'admin', false)
$$;
revoke all on function public.selah_is_admin() from public;
grant execute on function public.selah_is_admin() to anon, authenticated;

do $$
declare table_name text;
begin
  foreach table_name in array array['mission_trips','profiles','family_members','trip_selections',
    'trip_participants','journals','posts','comments','prayers','reports'] loop
    execute format('alter table public.%I enable row level security', table_name);
    execute format('revoke all on public.%I from public, anon, authenticated', table_name);
  end loop;
  foreach table_name in array array['profiles','family_members','trip_selections','trip_participants','journals'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', table_name);
    execute format('create policy owner_access on public.%I to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', table_name);
  end loop;
end $$;

grant select on public.mission_trips, public.posts, public.comments, public.prayers to anon, authenticated;
grant insert (user_id, trip_id, author, title, body, rating), update (trip_id, author, title, body, rating), delete on public.posts to authenticated;
grant insert (user_id, post_id, author, body), update (body), delete on public.comments to authenticated;
grant insert (user_id, post_id), delete on public.prayers to authenticated;
grant select, insert (user_id, post_id, reason) on public.reports to authenticated;

create policy browse_trips on public.mission_trips for select using (true);
create policy visible_posts on public.posts for select using (
  status = 'visible' or user_id = (select auth.uid()) or (select public.selah_is_admin())
);
create policy write_own_posts on public.posts for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'visible');
create policy edit_own_posts on public.posts for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy delete_own_posts on public.posts for delete to authenticated using (user_id = (select auth.uid()));

create policy read_comments on public.comments for select using (
  exists (select 1 from public.posts p where p.id = post_id and p.status = 'visible')
  or user_id = (select auth.uid())
);
create policy write_comments on public.comments for insert to authenticated with check (
  user_id = (select auth.uid()) and exists (select 1 from public.posts p where p.id = post_id and p.status = 'visible')
);
create policy edit_own_comments on public.comments for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy delete_own_comments on public.comments for delete to authenticated using (user_id = (select auth.uid()));

create policy read_prayers on public.prayers for select using (
  exists (select 1 from public.posts p where p.id = post_id and p.status = 'visible')
);
create policy add_own_prayer on public.prayers for insert to authenticated with check (
  user_id = (select auth.uid()) and exists (select 1 from public.posts p where p.id = post_id and p.status = 'visible')
);
create policy remove_own_prayer on public.prayers for delete to authenticated using (user_id = (select auth.uid()));

create policy admin_reads_reports on public.reports for select to authenticated using ((select public.selah_is_admin()));
create policy submit_report on public.reports for insert to authenticated with check (
  user_id = (select auth.uid()) and exists (select 1 from public.posts p where p.id = post_id and p.status = 'visible')
);

-- Save interest and replace the participant list in one transaction.
create function public.selah_select_trip(target_trip text, members uuid[]) returns void
language plpgsql security invoker set search_path = '' as $$
declare owner_id uuid := auth.uid();
begin
  if owner_id is null then raise exception 'Sign in to select a trip.'; end if;
  insert into public.trip_selections (user_id, trip_id) values (owner_id, target_trip)
  on conflict (user_id, trip_id) do update set trip_id = excluded.trip_id;
  delete from public.trip_participants where user_id = owner_id and trip_id = target_trip;
  insert into public.trip_participants (user_id, trip_id, member_id)
    select distinct owner_id, target_trip, member from unnest(members) as t(member);
end $$;
revoke all on function public.selah_select_trip(text, uuid[]) from public;
grant execute on function public.selah_select_trip(text, uuid[]) to authenticated;

-- The trusted role is assigned in Auth app_metadata by a project administrator.
create function public.selah_moderate(target_report uuid, decision text) returns void
language plpgsql security definer set search_path = '' as $$
declare target_post uuid;

begin
  if not public.selah_is_admin() then raise exception 'Administrator access is required.' using errcode = '42501'; end if;
  if decision is null or decision not in ('dismissed','hidden','archived','deleted') then
    raise exception 'Invalid moderation action.';
  end if;
  select post_id into target_post from public.reports where id = target_report;
  if not found then raise exception 'Report no longer exists.'; end if;
  if target_post is not null then
    perform 1 from public.posts where id = target_post for update;
  end if;
  perform 1 from public.reports where id = target_report and status = 'open' for update;
  if not found then raise exception 'This report has already been resolved.'; end if;
  if decision = 'dismissed' then
    update public.reports set status = decision where id = target_report;
  else
    if target_post is null then raise exception 'The reported post has already been removed.'; end if;
    update public.reports set status = decision where post_id = target_post and status = 'open';
    if decision = 'deleted' then
      delete from public.posts where id = target_post;
      if not found then raise exception 'The reported post has already been removed.'; end if;
    else
      update public.posts set status = decision where id = target_post;
      if not found then raise exception 'The reported post has already been removed.'; end if;
    end if;
  end if;
end $$;
revoke all on function public.selah_moderate(uuid, text) from public;
grant execute on function public.selah_moderate(uuid, text) to authenticated;

-- Fictional demonstration catalogue.
insert into public.mission_trips (id, city, country, title, mission_type, start_date, end_date, price, family_friendly, description, image) values
  ('chiang-mai', 'Chiang Mai', 'Thailand', 'Serve in the hills of Chiang Mai', 'Community outreach', '2027-02-06', '2027-02-13', 790, true, 'Partner with local churches in northern Thailand through children’s activities, community visits and shared meals.', 'photo-1528181304800-259b08848526'),
  ('cebu', 'Cebu', 'Philippines', 'Build alongside Cebu communities', 'Service projects', '2027-03-13', '2027-03-19', 650, true, 'Join local volunteers on practical service projects and spend time with the families who shape the community.', 'photo-1518509562904-e7ef99cdcc86'),
  ('siem-reap', 'Siem Reap', 'Cambodia', 'Learn and serve in Siem Reap', 'Youth ministry', '2027-04-10', '2027-04-18', 940, false, 'Support locally led youth programmes through creative activities, mentoring and time for shared reflection.', 'photo-1563492065599-3520f775eeed'),
  ('bali', 'Bali', 'Indonesia', 'Care for creation in Bali', 'Creation care', '2027-05-15', '2027-05-21', 810, true, 'Work alongside local partners on coastal stewardship and church-led community activities.', 'photo-1537996194471-e657df975ab4'),
  ('kathmandu', 'Kathmandu', 'Nepal', 'Walk alongside churches in Nepal', 'Community outreach', '2027-06-12', '2027-06-21', 1250, false, 'Spend time with local congregations, help with community-led projects and learn from their ministry.', 'photo-1544735716-392fe2489ffa'),
  ('da-nang', 'Da Nang', 'Vietnam', 'Serve and connect in Da Nang', 'Youth ministry', '2027-07-10', '2027-07-16', 720, true, 'Help local partners lead games and creative workshops for young people, with time for team prayer and reflection.', 'photo-1559592413-7cec4d0cae2b');

-- Add optional child age bands and catalogue suitability for matching.
alter table public.family_members
  add column if not exists child_age_band text check (child_age_band in ('5-9', '9-12', '12-18'));

alter table public.mission_trips
  add column if not exists child_age_bands text[] not null default '{}'
    check (child_age_bands <@ array['5-9', '9-12', '12-18']::text[]
      and array_position(child_age_bands, null) is null
      and (family_friendly or cardinality(child_age_bands) = 0));

-- Suitability and local mission for the fictional demo catalogue.
update public.mission_trips as trip
set child_age_bands = demo.bands
from (values
  ('chiang-mai', array['5-9', '9-12', '12-18']),
  ('cebu', array['9-12', '12-18']),
  ('bali', array['5-9', '9-12']),
  ('da-nang', array['12-18'])
) as demo(id, bands)
where trip.id = demo.id and trip.child_age_bands = '{}';

insert into public.mission_trips (id, city, country, title, mission_type, start_date, end_date, price, family_friendly, description, image, child_age_bands)
values ('singapore-service', 'Singapore', 'Singapore', 'Serve together in Singapore', 'Community outreach', '2027-03-20', '2027-03-21', 65, true, 'Take part in a family service weekend with supervised activities, community care, and opportunities for children and teens to help alongside their parents.', 'photo-1525625293386-3f8f99389edd', array['5-9', '9-12', '12-18'])
on conflict (id) do nothing;

-- Fictional local missions for the Explore catalogue.
insert into public.mission_trips (id, city, country, title, mission_type, start_date, end_date, price, family_friendly, description, image, child_age_bands)
values
  ('singapore-food-distribution', 'Singapore', 'Singapore', 'Pack and distribute food in Singapore', 'Community outreach', '2027-02-20', '2027-02-20', 0, true, 'Serve alongside a local church team to pack grocery bundles and support a neighbourhood collection point. Children can sort items and prepare encouragement cards with a parent or guardian, while older participants can help with packing and distribution.', 'photo-1593113598332-cd288d649433', array['5-9', '9-12', '12-18']),
  ('singapore-christmas-caroling', 'Singapore', 'Singapore', 'Sing Christmas carols in Singapore', 'Community outreach', '2027-12-18', '2027-12-18', 0, true, 'Join a local church team for a short rehearsal and an afternoon of Christmas caroling at a community venue. Children can sing with their family or help make greeting cards. Printed lyrics are provided, and no choir experience is needed.', 'photo-1512389142860-9c449e58a543', array['5-9', '9-12', '12-18'])
on conflict (id) do nothing;

alter table public.journals
  add column if not exists entry_kind text not null default 'reflection'
    check (entry_kind in ('reflection', 'testimony', 'thanksgiving'));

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

alter table public.journals
  add column if not exists template jsonb
    check (template is null or (
      entry_kind = 'reflection' and jsonb_typeof(template) = 'object'
      and template <> '{}'::jsonb and octet_length(template::text) <= 262144
    ));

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

commit;
