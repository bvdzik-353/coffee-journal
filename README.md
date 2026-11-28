# Coffee Journal

A local-first coffee brewing journal built with React, TypeScript, and Vite. Data is stored in browser IndexedDB; optional Supabase accounts add private cloud sync and moderated public catalogs.

## Features

- Centered Home screen with separate Beans, Grinders, Brew, and Recipes sections
- Brew timer with recipe scaling and grind-setting notes
- Coffee bean and grinder catalogs; create and edit custom recipes
- Brew journal and local JSON backup/restore
- Optional email/password accounts with emailed-code sign-in, plus offline-first account sync
- Community catalogs for grinders, brewing methods, and coffee products, with admin approval
- Installable Progressive Web App

## Development

Requirements: Node.js 22 or newer.

```bash
npm ci
npm run dev
```

Vite prints the local browser URL after the server starts.

## Checks

```bash
npm test
npm run lint
npm run build
```

## Install the app

The published app is hosted on [GitHub Pages](https://bvdzik-353.github.io/coffee-journal/). Once the Pages deployment has completed, open the site in a supported browser and use its **Install app** option. The app uses browser-local storage; export a JSON backup before clearing site data or changing browsers.

## Configure cloud accounts and catalogs

The app remains usable locally without cloud configuration. To enable accounts, cloud sync, and community catalogs:

1. Create a Supabase project and run [`supabase/migrations/202611270001_initial_cloud.sql`](./supabase/migrations/202611270001_initial_cloud.sql) in its SQL Editor.
2. In Supabase Authentication, enable the Email provider and set the minimum password length to 8. Configure the sign-in and sign-up email templates to include `{{ .Token }}` (the app verifies emailed codes), keep `{{ .ConfirmationURL }}` in the password-recovery template, configure a production SMTP provider, and allow both `https://bvdzik-353.github.io/coffee-journal/` and `http://localhost:5173/coffee-journal/` as redirect URLs.
3. Add the project URL as the GitHub Actions variable `VITE_SUPABASE_URL` and its **publishable/anon** key as `VITE_SUPABASE_ANON_KEY` under repository **Settings → Secrets and variables → Actions → Variables**. These values are included in the public frontend build; never put a `service_role` key in Vite or GitHub Actions frontend variables.
4. Deploy `main`, sign in once with the administrator email, then add that user's UUID to `public.app_admins` using the Supabase SQL Editor:

   ```sql
   insert into public.app_admins (user_id)
   select id from auth.users where email = 'admin@example.com'
   on conflict do nothing;
   ```

5. In Home, choose whether to merge local device data into the account. The merge copies only IDs not already in the account; it never overwrites account data, and the original device database remains intact. If a record is later edited on both this account and another device since the last sync, sync pauses and asks which version to keep.

Account & Sync offers password sign-in and sign-up, an emailed-code alternative, and a password reset link. Accounts created with codes can set their first password there, and signed-in users can change it at any time.

The SQL policies allow public reads of approved catalog entries, restrict personal records to their owner, and restrict moderation to the administrator list. User submissions and edits remain private until approved. The Supabase project is hosted by Supabase; it does not consume Azure for Students credits. Self-hosting on Azure is possible but requires maintaining the server, database, SMTP, updates, backups, and monitoring.

## Local cloud testing (optional)

To exercise the cloud/account features on `localhost` without touching the production Supabase
project, create a free separate Supabase project and add a gitignored `.env.local`:

```env
VITE_SUPABASE_URL=https://<your-test-project>.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable/anon key>
```

Apply `supabase/migrations/202611270001_initial_cloud.sql` to the test project, configure Auth
(minimum password length 8, email templates, redirect URLs for `http://localhost:5173/coffee-journal/`),
then run `npm run dev`. Remove or rename `.env.local` to go back to local-only mode.

## Deployment

Pushing to `main` runs the GitHub Actions workflow that builds and deploys the site to GitHub Pages.
