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
