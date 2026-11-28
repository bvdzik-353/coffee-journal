# Coffee Journal — Agent Guide

Local-first React 19 + TypeScript + Vite PWA (installable, deployed to GitHub Pages). Data lives in IndexedDB; Supabase is optional and only activates when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are both set. Guest use and offline edits must keep working without cloud config.

## Commands

```bash
npm ci                 # Node 22+ (CI uses 22)
npm run dev            # Vite dev server
npm test               # vitest run (single pass, no watch)
npm run lint           # oxlint (not ESLint)
npm run build          # tsc -b && vite build — there is no separate typecheck script
npx vitest run src/domain/timer.test.ts        # single file
npx vitest run src/domain/timer.test.ts -t "name"  # single test
```

`npm run build` typechecks the whole `src` tree; `npm run lint` does not, so run both.

## Working boundaries and approval

- Operate only inside `C:\dev`. Do not read, create, modify, or delete files outside that folder, and do not create worktrees or temp files elsewhere. Ask first if a task seems to require it.
- Never commit, push, force-push, or open a PR without explicit user approval. When asking, state what changed, which files, the approach taken, and the verification results (`npm test`, `npm run lint`, `npm run build`).
- Even after approval, **do not execute** `git commit` / `git push` / `gh pr create` yourself. Provide the exact terminal path (working directory) and the exact commands so the user runs them. Branches are cheap: one topic = one branch = one PR.

## Making changes (branch + PR workflow)

`main` is protected by the `Protect main` ruleset: no direct push, no force push, no deletion; every change requires a pull request with a green `verify` check. Branches are lightweight pointers — create one per topic.

1. Start from a fresh `main`:
   ```powershell
   git switch main
   git pull
   ```
2. Create a topic branch (`feat/...`, `fix/...`, `refactor/...`, `chore/...`, `docs/...`):
   ```powershell
   git switch -c feat/krotka-nazwa
   ```
3. Make changes, then verify before pushing:
   ```powershell
   npm run lint
   npm test
   npm run build
   ```
4. Commit and push the branch:
   ```powershell
   git add -A
   git commit -m "feat: co zmieniles"
   git push -u origin feat/krotka-nazwa
   ```
5. Open the PR from the link Git prints (or repo → Compare & pull request). Wait for the green `verify` check, then **Squash and merge** → **Delete branch**.
6. Return locally to `main`:
   ```powershell
   git switch main
   git pull
   git branch -d feat/krotka-nazwa
   ```

Deploy to GitHub Pages runs automatically after a merge to `main`. The agent never executes commit/push/PR creation — it gives the commands above for the user to run.

## Toolchain quirks

- Tests are colocated `*.test.ts` (no `.tsx` tests, no jsdom, no vitest config). Only pure `src/domain` logic and `src/storage` are tested; IndexedDB tests must start with `import 'fake-indexeddb/auto'`.
- `tsconfig.app.json` sets `verbatimModuleSyntax` (use `import type`), `erasableSyntaxOnly` (no `enum`, `namespace`, or constructor parameter properties), and `noUnusedLocals`/`noUnusedParameters`.
- Imports are relative (no path aliases). Global CSS classes (`card`, `btn-primary`, `input-field`, `btn-secondary`) come from `src/index.css`; components mix them with inline styles.
- `vite.config.ts` hardcodes `base: '/coffee-journal/'`, and the PWA manifest `start_url`/`scope` match it. New asset or link URLs must include that base path.
- Without `VITE_SUPABASE_*` at build time, Vite constant-folds `isCloudConfigured` to `false` and tree-shakes the entire auth UI. A local `npm run build` therefore does not include or exercise password/recovery code; use a `.env` for runtime checks or rely on `tsc` plus the deployed build.

## Architecture

- `src/App.tsx` is the single owner of app state: auth session, active `AppTab`, repositories, and all record loading/saving. Views are presentational and receive callbacks; do not add a store or router.
- `src/ui/Layout.tsx` defines `AppTab` and `HOME_TILES`. `Account & Sync` is intentionally a dedicated tile after `Stats`; `App.tsx` renders `AccountPanel` + `CloudSyncPanel` on the `account` tab (not on Home). `Community`/`Admin review` tiles are hidden unless cloud is configured / the user is an admin.
- Repositories: `src/storage/repositories.ts` (interfaces) and `src/storage/indexedDbRepository.ts` (`createLocalRepositories(userId?)`). Guest data uses `coffee-journal-db`; each signed-in user gets `coffee-journal-db-user-${userId}`. `App.tsx` keeps a separate guest repo set for migration.
- Cross-component updates use window events, not context: `coffee-journal-local-change` (after writes, triggers sync and BackupCard refresh) and `coffee-journal-community-updated` (catalog refresh). Dispatch/listen consistently when adding features.

## Auth and sync rules

- Supabase Auth owns credentials. Never add a password column/table, and never store passwords, hashes, service-role keys, or SMTP credentials in app storage or the bundle.
- Auth lives in `src/ui/AccountPanel.tsx`: email/password sign-in and sign-up with an emailed confirmation code, OTP fallback, set/change password via `updateUser`, and password recovery. Validation and Supabase error mapping are in `src/domain/password.ts`; recovery redirect detection is in `src/storage/supabaseClient.ts` and `src/App.tsx`. `PASSWORD_AUTH_TASKS.md` tracks the build and manual test matrix.
- `src/storage/supabaseClient.ts` exports `supabase` as `null` when unconfigured. Every Supabase call must be guarded (`if (!supabase) return`) and the UI must degrade to a local-only message.
- Account writes/deletes enqueue sync work in the same IndexedDB transaction; `src/storage/cloudSync.ts` syncs brews, coffees, grinders, and custom recipes to `public.user_records` via an outbox, baselines, and tombstones. Built-in recipes (`isBuiltIn`) are never queued or uploaded.
- Sync runs manually, on `online`, and on `coffee-journal-local-change`. Both sides changed since baseline → return conflicts and let the user pick local vs remote; never auto-resolve.
- First account use offers merge-guest or keep-separate. Merge copies only IDs missing from the account and never overwrites; the guest DB stays intact. Preserve this and the account-scoped DB naming when touching auth.

## Database and moderation

- Schema, RLS, and RPCs live in `supabase/migrations/202611270001_initial_cloud.sql`. The project owner has already applied it — do not rerun it; auth work needs no migration.
- `public.community_catalog_entries` is public approved data; `public.community_catalog_submissions` is private pending work. Approved reads are public, personal records are owner-only.
- Admin membership is `public.app_admins`, checked via the `is_app_admin` RPC. RLS/functions are the security boundary; hiding the Admin tile is only UX.

## Current work in progress

Password auth (T1–T13) is implemented and committed. Backlog N1–N9 done (CI, deploy gates, PR
template, AGENTS.md flows, App split, account/sync panels moved, auth redirect helper). Remaining:
- N3 — branch protection (done in GitHub Settings, ruleset "Protect main").
- N5 — separate Supabase test project (manual, user-created `coffee-journal-test`).
- N10 — opportunistic cleanup (inline styles, component tests, indexedDbRepository split).
- Manual test matrix T8/T9 scenarios requiring a real email inbox. See `PASSWORD_AUTH_TASKS.md`.

## How it connects (read this before changing a flow)

1. **App start** — `src/main.tsx` → `App` → `supabase.auth.getSession()` /
   `onAuthStateChange` (`src/storage/supabaseClient.ts`) → `createLocalRepositories(userId)` →
   `loadAll()` → `Layout`.
2. **Record write** — view → callback in `App` → `repo.save*` → IndexedDB transaction
   (+ sync queue entry) → `coffee-journal-local-change` event → sync/backup.
3. **Sync** — outbox + baseline + tombstone (`src/storage/cloudSync.ts`) →
   `public.user_records` → conflict → user picks local/remote (never auto-resolve).
4. **Community** — submission → RPC → admin review → `community_catalog_entries` →
   `coffee-journal-community-updated` → `App` → shared beans/grinders/methods.
5. **Password recovery** — `resetPasswordForEmail` → link → `isRecoveryUrl()` /
   `PASSWORD_RECOVERY` → `account` tab → `updateUser({ password })`.

### Where to add a new thing

| Change | Files to touch |
|---|---|
| New record type | `src/domain/types.ts` → `src/storage/repositories.ts` → store in `indexedDbRepository.ts` → mapping in `cloudSync.ts` → state in `App.tsx` |
| New tab | `AppTab` + `HOME_TILES` in `src/ui/Layout.tsx` → branch in `App.tsx` |
| New window event | dispatch after write + listener in `App.tsx`/panel; both sides at once |
| New auth screen | `src/ui/AccountPanel.tsx` (+ `src/domain/password.ts` for validation/mapping) |
| New Supabase error text | `mapAuthError` in `src/domain/password.ts` + test |

## Deployment notes

- Push to `main` runs `.github/workflows/deploy.yml`: `npm ci` → `npm run lint` → `npm test` → `npm run build` (with `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` from repository **Variables**), then publishes `dist` to GitHub Pages.
- A separate `.github/workflows/ci.yml` runs the same checks on pull requests.
- Those values are public in the frontend bundle; only the publishable/anon key belongs there. Never print, commit, or request secret/service-role keys or SMTP passwords.
- `.env` is gitignored; `.env.example` documents the two variables.
