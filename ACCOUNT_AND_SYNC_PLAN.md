# Account Password and Sync Tile — Implementation Plan

## Status

Implemented in the current worktree: password sign-in/sign-up, retained email-code sign-in,
set/change password, and recovery. See `PASSWORD_AUTH_TASKS.md` for the task log, verification
results, and the remaining manual Supabase setup. The Account & Sync Home tile and panel
relocation remain intentional.

## Current behavior and connections

- The app is a React/Vite PWA. `src/App.tsx` owns the active tab and restores/listens for Supabase auth sessions.
- `src/storage/supabaseClient.ts` initializes Supabase from `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; without these values the app is local-only.
- `src/ui/AccountPanel.tsx` currently lets a user request an email OTP (`signInWithOtp`), verify it (`verifyOtp` type `email`), and sign out. It has no password flows.
- `src/ui/CloudSyncPanel.tsx` owns initial migration choice and cloud-sync controls.
- `src/ui/Layout.tsx` defines Home tiles and app tabs. The Account & Sync tile is after Stats in the current worktree; `src/App.tsx` now renders AccountPanel and CloudSyncPanel on that tab rather than on Home.
- `src/storage/indexedDbRepository.ts` uses a guest database and a separate per-user database. `src/storage/cloudSync.ts` synchronizes account records to Supabase. Authentication must continue to resolve to the same Supabase user ID so current data remains attached to the account.
- The Supabase migration already creates private user records, catalog tables, RLS, and admin moderation. Passwords belong to Supabase Auth and need no custom database table or migration.

## Confirmed requirements

- Add email/password sign-up and password sign-in as the primary account access flow.
- Retain email one-time-code sign-in as an alternative.
- Require password confirmation and a minimum length of 8 characters; keep Supabase's password policy consistent.
- Existing OTP users can sign in with their code and set their first password from Account & Sync. The same form may be used to change a password.
- Provide “Forgot password?” email recovery and a form to set a new password after following the recovery link.
- Keep Account & Sync as a dedicated Home tile after Stats, with account and cloud-sync controls together.
- Preserve optional accounts, local-only operation, account-scoped IndexedDB, queued offline changes, and existing cloud sync/migration behavior.

## Proposed implementation steps

1. **Add password validation**
   - Add a small shared validation helper for minimum length and matching confirmation.
   - Keep password values only in transient component state and pass them directly to Supabase Auth.

2. **Extend the existing AccountPanel without removing OTP**
   - Make email/password sign-in the default view using `signInWithPassword`.
   - Add account creation using `signUp`, email confirmation, and a code-verification state. For new registrations, verify the signup code with the appropriate Supabase OTP type; do not conflate signup verification with the current email sign-in OTP type.
   - Keep the existing OTP login path available.
   - For any signed-in user, expose set/change-password using `updateUser({ password })`. This avoids guessing whether a Supabase user already has a password.
   - Add a reset request using `resetPasswordForEmail`; use the deployed app base URL as the redirect.
   - Handle Supabase's `PASSWORD_RECOVERY` auth event at the app level and show the new-password form after the recovery link returns to the app.
   - Keep errors, loading, and success states visible; avoid revealing whether an email belongs to an account during reset requests.

3. **Keep the account tile and sync together**
   - Review the uncommitted `src/ui/Layout.tsx` and `src/App.tsx` tile relocation; preserve it and finish any missing UI wiring only if needed.
   - Keep the tile available to signed-out users and show a useful local-only message when cloud configuration is absent.
   - Do not change data repository identity, migration choice, or sync logic as part of password support.

4. **Document configuration and recovery**
   - Update README with password/OTP choices, email confirmation, password recovery redirect, and the Supabase minimum password setting.
   - Do not include any SMTP credentials or secret keys.

5. **Validate**
   - Add focused unit tests for minimum-length and confirmation-match validation.
   - Run `npm test`, `npm run lint`, and `npm run build`.
   - Manually verify: new password account + confirmation code; password sign-in; retained OTP sign-in; existing OTP account sets a password; wrong/short/mismatched password messages; forgot-password email and recovery update; sign-out; refresh/session restoration; both sync controls remain functional; local-only behavior still works.

## Out of scope

- Replacing Supabase Auth, adding a custom password database, or changing the SQL migration/RLS model.
- Removing email OTP.
- Changing how guest records merge, how conflicts resolve, or how account data is synced.
- Committing or pushing changes unless the user asks.
