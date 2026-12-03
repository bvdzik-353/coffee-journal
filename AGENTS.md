# Coffee Journal — Agent Guide

Shared operational instructions for all AI coding agents (OpenCode, GitHub Copilot, other models).

## Project & stack

- Local-first PWA `coffee-journal`: React 19 + TypeScript + Vite, `vite-plugin-pwa`, deployed to GitHub Pages via `.github/workflows/deploy.yml` on push to `main`. Node >=22.
- Source of truth for user data is local IndexedDB (`src/storage/indexedDbRepository.ts`): guest DB `coffee-journal-db`, per-user `coffee-journal-db-user-<userId>`; fully offline; guest use and offline edits must keep working without cloud config.
- Optional Supabase cloud layer: `src/storage/cloudSync.ts` (outbox/baselines/tombstones → `user_records`), `src/storage/communityCatalogRepository.ts`, `supabase/migrations/`.
- Backup/restore: `src/storage/backupJson.ts` exports brews/coffees/grinders and custom recipes (`isBuiltIn` excluded). UI: `src/ui/BackupCard.tsx`, shown in the **Account & Sync** tab (there is no Stats tab); local-data totals (grinders, added recipes, coffees, brews) are shown at the top of Account & Sync.

## Invariants & data flow

- **Cloud guard everywhere**: every Supabase-touching path needs `if (!supabase)` / `isCloudConfigured`; degrade to local-only without errors when env vars are unset or user is offline.
- **Built-in recipes**: `DEFAULT_RECIPES` (`src/domain/defaultRecipes.ts`) seed locally, never queued in `syncQueue` (save or delete). Copying a community recipe creates a new record with new UUID and `isBuiltIn: false`.
- Sync: outbox + baselines + tombstones in `cloudSync.ts`; both sides changed → conflict, user picks local vs remote, never auto-resolve; triggers: manual, `online`, `coffee-journal-local-change`.
- Auth: Supabase Auth owns credentials; never add a password column/table; never store passwords/hashes/service-role keys/SMTP creds in storage or bundle. First account use offers merge-guest or keep-separate; merge copies only missing IDs, never overwrites.
- Window events: `coffee-journal-local-change` after writes (sync/backup), `coffee-journal-community-updated` after moderation actions.
- Local writes never require the cloud layer; guest mode must stay fully functional.

## Community & moderation

- User submissions go through RPC `submit_catalog_item` (`status = 'pending'`).
- Approved entries are public in `community_catalog_entries` (beans, grinders, methods, recipes); viewable in Community, brewable in `BrewTimerView`, copyable locally. The Community tab (`CommunityCatalogView`) splits the catalog into four sections: **Beans, Grinders, Recipes, Discussions**. Recipes shows built-in `DEFAULT_RECIPES` first, then approved community recipes; users submit their own recipes for admin approval. `brew_method` kind remains in the database schema (still merged into app brew methods / admin-manageable) but is parked: not shown in the four sections and not submittable from the community UI.
- **Discussions** are separate from the catalog: tables `community_discussions` + `community_discussion_replies`, public reads, signed-in users create topics/replies, authors delete their own; **no admin approval** (moderation = delete). Admin deletion uses SECURITY DEFINER RPCs `admin_delete_community_discussion`, `admin_delete_community_discussion_reply` (`is_app_admin()`), surfaced in `AdminReviewView`; after actions dispatch `coffee-journal-community-updated`. Discussions do NOT go through `submit_catalog_item`.
- Admin checks use `app_admins` + `is_app_admin()`; review/update/delete via SECURITY DEFINER RPCs (`review_catalog_submission`, `admin_update_community_entry`, `admin_delete_community_entry`, `admin_update_community_method`, `admin_update_community_bean`).
- After moderation actions dispatch `coffee-journal-community-updated`. Coffee ratings use RPCs `submit_community_coffee_rating`, `get_community_coffee_ratings`, `get_community_coffee_average`.
- Submissions stay private until an admin approves them.

## Database & migrations

- Schema, RLS, RPCs: `supabase/migrations/`; add new migration files, never edit existing ones. Base: `202611270001_initial_cloud.sql` (already applied).
- RLS: personal records owner-only; approved catalog entries public reads.

## Security, Git & deployment

- Never read/write `.env.local` contents; only `.env.example` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) is the template.
- Never add `Co-authored-by` commit trailers, including `Co-authored-by: Copilot` trailers, under any circumstances. Do not modify `.github/workflows/` without explicit instruction. Never print, commit, or request secret/service-role keys or SMTP passwords.
- Git: work directly on `main` — no PRs, no approval gates; standard flow is local `git commit` + `git push origin main` after `npm run lint`, `npm test`, and `npm run build` pass.
- Never push to branches other than `main`.
- Never commit generated build output (`dist/`).

## Conventions

- Dark coffee theme via own CSS (`src/index.css` classes `card`, `btn-primary`, `input-field`, `btn-secondary`); no heavy external UI component library.
- Layers: `src/domain/` (pure logic/validation) → `src/storage/` (persistence/cloud) → views (`src/features/`, `src/ui/`). No store/router; `src/App.tsx` owns state.
- Offline UX: `src/ui/OfflineBanner.tsx` reflects offline state; local writes keep working.
- Global CSS classes come from `src/index.css`; components may mix with inline styles.

## Commands

```bash
npm ci
npm run dev
npm test
npm run lint
npm run build
npx vitest run src/domain/timer.test.ts  # single test file
```

## Definition of Done

Before finishing any task, run: `npm run lint`, `npm test`, `npm run build` — all must pass.
- Always run `npm test` for every task; do not skip tests based on the change seeming small or low-risk.
If a new SQL migration was added, state which file to run in the Supabase SQL Editor.
- Re-run all checks after any change.

## Working boundaries & approval

- Operate only inside the project working directory; do not touch files outside it.
- Never commit or push without explicit user approval; when instructed, use the standard flow: local git commit + git push origin main after npm run lint, npm test, and npm run build pass.
- Never read or write `.env.local` from app code; it stays untracked.

## Toolchain quirks

- Tests are colocated `*.test.ts` / `*.test.tsx`; pure `src/domain` + `src/storage` logic is the core; IndexedDB tests start with `import 'fake-indexeddb/auto'`; component tests use `@testing-library/react` + jsdom. No path aliases; all imports are relative.
- `tsconfig.app.json` enforces `verbatimModuleSyntax`, `erasableSyntaxOnly`, `noUnusedLocals`/`noUnusedParameters`.
- Imports relative, no aliases; global CSS classes `card`, `btn-primary`, `input-field`, `btn-secondary` from `src/index.css`; inline styles mixed in components.
- `vite.config.ts` hardcodes `base: '/coffee-journal/'`; PWA manifest `start_url`/`scope` match; new asset/link URLs must include that base path.

## How it connects

1. App start: `src/main.tsx` → `App` → `supabase.auth.getSession()`/`onAuthStateChange` → `createLocalRepositories(userId)` → `loadAll()` → `Layout`.
2. Record write: view → App callback → repo.save* → IndexedDB tx (+ sync queue) → `coffee-journal-local-change` → sync/backup.
3. Sync: outbox + baseline + tombstone → `public.user_records` → conflict → user picks local/remote (never auto-resolve).
4. Community: submission → RPC → admin review → `community_catalog_entries` → `coffee-journal-community-updated` → App → shared beans/grinders/methods.
5. Password recovery: `resetPasswordForEmail` → link → `isRecoveryUrl()`/`PASSWORD_RECOVERY` → account tab → `updateUser({ password })`.

## Where to add a new thing

| Change | Files to touch |
|---|---|
| New record type | `src/domain/types.ts` → `src/storage/repositories.ts` → `indexedDbRepository.ts` → mapping in `cloudSync.ts` → state in `App.tsx` |
| New tab | `AppTab` + `HOME_TILES` in `src/ui/Layout.tsx` → branch in `App.tsx` |
| New window event | dispatch after write + listener in `App.tsx`/panel; both sides at once |
| New auth screen | `src/ui/AccountPanel.tsx` (+ `src/domain/password.ts`) |
| New Supabase error text | `mapAuthError` in `src/domain/password.ts` + test |

## Deployment notes

- Deploy workflow runs the full check chain (`npm ci` → `npm run lint` → `npm test` → `npm run build`).
- `.env` is gitignored; `.env.example` documents `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`.
