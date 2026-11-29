-- Fictional local missions for the Explore catalogue.
insert into public.mission_trips (id, city, country, title, mission_type, start_date, end_date, price, family_friendly, description, image, child_age_bands)
values
  ('singapore-food-distribution', 'Singapore', 'Singapore', 'Pack and distribute food in Singapore', 'Community outreach', '2027-02-20', '2027-02-20', 0, true, 'Serve alongside a local church team to pack grocery bundles and support a neighbourhood collection point. Children can sort items and prepare encouragement cards with a parent or guardian, while older participants can help with packing and distribution.', 'photo-1593113598332-cd288d649433', array['5-9', '9-12', '12-18']),
  ('singapore-christmas-caroling', 'Singapore', 'Singapore', 'Sing Christmas carols in Singapore', 'Community outreach', '2027-12-18', '2027-12-18', 0, true, 'Join a local church team for a short rehearsal and an afternoon of Christmas caroling at a community venue. Children can sing with their family or help make greeting cards. Printed lyrics are provided, and no choir experience is needed.', 'photo-1512389142860-9c449e58a543', array['5-9', '9-12', '12-18'])
on conflict (id) do nothing;
