# Selah

Selah is a Christian mission trip discovery and community app. Supabase Auth and PostgreSQL handle accounts, private records, trip selections and community activity.

## Run the complete app locally

Start Docker Desktop, then run these commands from the workspace:

```sh
npm ci
npm run start:local
```

Open [Selah](http://127.0.0.1:3000). The first run downloads the Supabase containers, applies the schema and loads the fictional trip catalogue. Register from the Sign in dialog. The local auth configuration activates accounts immediately.

Use `npm run dev:local` for hot reload while editing. Press Ctrl+C to stop Next.js. Use `npm run local:stop` to stop the database and Auth services. Local data remains in the Docker volume between runs.

## Run with a hosted Supabase project

1. Create or select a Supabase project and run [supabase_setup.sql](supabase_setup.sql) once in its SQL Editor. Email/password sign-in must be enabled.
2. Copy `.env.example` to `.env.local`. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to the project URL and public anonymous key. Keep `.env.local` private.
3. Set the Supabase Auth Site URL to `http://localhost:3000` for local development and add the app's full welcome URL (for example, `http://localhost:3000/welcome`) to the allowed redirect URLs. Registration shows an email confirmation prompt when your project requires confirmation.
4. Run `npm install` and `npm run dev`, then open [localhost:3000](http://localhost:3000).

Run `npm run typecheck` to check the application. For a production build connected to the hosted project, keep the same environment variables available during both `npm run build` and `npm start`.

If you already ran the setup SQL before the traveller profile update, apply [the traveller profile migration](supabase/migrations/20261128000001_traveller_profile.sql) in the hosted SQL Editor. The local launcher applies it automatically. Legal name, contact details, health needs, mission experience and spiritual notes are private profile fields.

For a hosted database created before child age matching was added, apply [the child age group migration](supabase/migrations/20261128000002_child_age_groups.sql). The local launcher applies it automatically.

For a hosted database created before the welcome page was added, apply [the welcome entries migration](supabase/migrations/20261128000004_welcome_entries.sql). Welcome testimony and thanksgiving entries use the private journal.

For a hosted database created before Community media was added, apply [the community media migration](supabase/migrations/20261128000005_community_media.sql). It configures the private Supabase Storage bucket and keeps previously published reviews. Reel soundtrack playback is optional for viewers.

For a hosted database created before the guided journal was added, apply [the journal template migration](supabase/migrations/20261128000006_journal_template.sql). Existing entries remain readable and editable.

For private journal photos and custom sections, apply [the journal extras migration](supabase/migrations/20261128000007_journal_extras.sql) to an existing hosted database. The local launcher applies it automatically.

## Administrator setup

Create the account through Selah and use its exact email address in the SQL below. On hosted Supabase, use the SQL Editor. On the local stack, open a PostgreSQL prompt with `docker exec -it supabase_db_selah psql -U postgres -d postgres`. After running the SQL, sign out and back in to refresh the account’s role.

```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
  || '{"selah_role":"admin"}'::jsonb
where email = 'replace-with-admin-email@example.com';
```

## Verify the demo

- As a visitor, search by destination, earliest departure, latest return and maximum SGD budget. Open a trip and verify its details.
- Register, save your profile, and add a family member. Save the trip with that participant, refresh, and verify the selection persists.
- Create and edit a private reflection. Publish a trip review with a rating. Check prayer toggling, commenting and reporting.
- In a separate browser session, sign in as the assigned administrator. Process the report and verify the post disappears from the public feed.
- As a second traveller, verify you cannot access the first traveller’s family or journal or change their post or comments. Check the workflow on a narrow screen.

## MVP decisions

Trips are fictional and prices are in SGD. A selection records interest. Family records use a name and relationship. Any signed-in traveller may review a trip. Reports accept a free-text reason. Hidden and archived reviews remain accessible to their author and administrators. Deleted posts remove their comments and prayer reactions and retain the report record.
