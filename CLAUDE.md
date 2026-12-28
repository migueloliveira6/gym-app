# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project state

`PLAN.md` (in European Portuguese) is the full spec for a personal, offline, single-user Android gym-logging app (Liftoff-style), built as Expo SDK 58 + TypeScript + SQLite. It is the source of truth: its function signatures are contracts between tasks and must not be renamed. `DECISIONS.md` records every choice the plan left open; read it before changing anything it covers. Task 15, the coach ("Treinador"), was asked for later and is not in the plan: see its section in `DECISIONS.md`. The plan's 14 tasks are done and merged into `main`, which is pushed to GitHub (`origin`, public repo). Pushes to `main` deploy the web version once the repo is linked to Vercel.

## How to work here

- For new work, branch off `main`; the user decides when to merge and push.
- Per-task cycle: write the listed tests and see them fail for the right reason → implement the minimum → `npm test` and `npx tsc --noEmit` → small commit, imperative English message.
- If an ambiguity changes what the user sees in the app, ask. Otherwise decide and record it in `DECISIONS.md`. Where an Expo/library API differs from the plan, follow current official docs and note the difference in `DECISIONS.md`.
- Out-of-scope ideas go to an "Ideias" list in `DECISIONS.md`, not into code.
- Dependencies: only those in the plan's Stack section plus `expo-sharing`, `expo-document-picker`, `expo-file-system`, `expo-keep-awake`. Anything else must be justified in `DECISIONS.md`.
- Never invent exercise data; use only what is copied from `yuhonas/free-exercise-db` into `assets/exercises.json`.
- Language: UI text in European Portuguese only. Identifiers, comments and commits in English.
- The user codes in Python and web: keep code simple and readable.

## Commands

```
npm test                      # jest once (jest-expo preset, tests live only in tests/)
npx jest tests/domain/e1rm.test.ts   # single test file
npx jest -t "name of test"    # single test by name
npx tsc --noEmit              # typecheck (also npm run typecheck)
npx expo start                # dev in Expo Go (switch to a dev build if a module requires it)
npx expo export -p android --output-dir <tmp>   # quick check that the Android bundle compiles
npx expo install <pkg>        # always use instead of npm install for app deps (SDK-compatible versions)
npx expo install <pkg> -- --dev   # dev dependency (in PowerShell: "--" --dev)
npx expo-doctor
eas build -p android --profile preview   # APK
npm run build:web             # web build for Vercel: expo export -p web + scripts/web-precache.js
```

`.claude/launch.json` has an `expo-web` config for previewing in the browser pane; check phone sizes (360 × 640 and 390 × 844).

## Architecture

- **`src/domain/`**: pure TypeScript, **no `react-native` imports**. e1RM (Epley, `r <= 12`, else `null`; rounded to 0.1 kg), volume, PR detection, rank standards/scoring (`exerciseStandards.ts` gives every weighted exercise a rank: nearest main lift × factor), `parseDecimal` (accepts `,` and `.`), `toLisbonDate`. `workoutFlow.ts` decides which exercise and set the workout screen shows, and the suggested values.
- **`src/domain/coach/`** (the "Treinador"): a rule engine with no network and no randomness. `training.ts` + `slots.ts` build the week, `nutrition.ts` + `meals.ts` the meals, `adapt.ts` the weekly suggestions; these are pure. `coach.ts` is the only one that touches the database. The rules and numbers are explained in `docs/treinador.md`: change both together, and raise `ENGINE_VERSION`. Old plans are shown as they were saved, never recalculated. Food values in `assets/foods.json` are copied from USDA FoodData Central: never invent them.
- **`src/db/`**: `Db` interface (`run/all/get/transaction`) with an `expo-sqlite` adapter; hand-written SQL; migrations via `PRAGMA user_version`; foreign keys on. Repositories in `src/db/repos/` take a `Db` as their first argument. Tests use `better-sqlite3` in-memory behind the same interface (`tests/helpers/memoryDb.ts` → `createMemoryDb()`). The web app (Task 14) uses `createWebDb()` in `src/db/webDb.ts` (sql.js, saved whole to IndexedDB after each write) behind the same interface; repos and migrations must not change.
- **`src/state/activeWorkout.ts`**: zustand is only a cache. Every mutation writes to SQLite **before** updating the store, so a killed app resumes exactly via `getActiveWorkout`. Only `chosen` (what the person went to look at) is memory-only. The end-of-workout screen computes its ranks itself (`workoutRanks`).
- **`src/services/`**: `restTimer.ts` stores an absolute `endsAt` (ms epoch) in `settings.rest_ends_at` plus a local notification, never a decrementing counter. `backup.ts` handles JSON backup (v1, import is all-or-nothing in one transaction) and CSV.
- **`app/`**: expo-router screens (at the repo root, not `src/app/` as current Expo templates and docs assume; never create `src/app/`). They only wire domain + repos together. The tab bar is our own floating dock at the bottom (`src/ui/Dock.tsx`, on `expo-router/ui`), the same on Android and web. Shared UI lives in `src/ui/`; import with the `@/` alias (`@/*` → `src/*`). The active workout screen (`app/workout/[id].tsx`, pieces in `src/ui/workout/`) shows one exercise at a time, is the core and must be fast one-handed.
- **Look ("Duas metades", spec in `docs/superpowers/specs/`)**: every screen is a sage top half for reading and an ink bottom half for touching, made with `Halves` / `HalvesScroll` / `HalvesList` + `TopBar` (`src/ui/Halves.tsx`); no native headers. Colours only from `src/ui/theme.ts`, text only through `Text` (Figtree), icons only from `Icon`. Rare actions go in a ⋯ `Menu`. Touch targets are 48 dp; `hitSlop` does nothing on web. Ranks are drawn only by `src/ui/Rank.tsx`.
- **How an exercise is done**: `assets/photos/<id>.webp` (start and end side by side) and `src/ui/photoFiles.ts` are written by `scripts/fetch-exercise-photos.js`; never edit them by hand. The muscle map is `MuscleMap.tsx` with third-party shapes in `bodyShapes.ts` (MIT notice inside, keep it).
- **Web-only behaviour** lives in `.web.ts` siblings (`openAppDb`, `backupFiles`, `alert`, `serviceWorker`): Metro picks them on web, while Android and jest use the plain file. Use `showAlert` from `@/ui/alert`, never `Alert.alert` directly (it does nothing on web). The PWA files are in `public/` (`index.html` template, `manifest.json`, `sw.js`). `scripts/web-precache.js` lists what the service worker saves on install (`precache.json`) and the photos, saved later into a cache that new versions keep (`photos.json`).
- **`tests/`** mirrors `src/` (`tests/domain`, `tests/db`, `tests/services`, `tests/ui`).

## Data invariants

- 9 tables (see PLAN.md "Modelo de dados", plus `coach_plans`). UUID text ids generated in the app. Dates are ISO 8601 UTC in the DB, shown in `Europe/Lisbon`. Weights in kg as `REAL`, reps as integers.
- PRs and ranks are **never stored**: always computed from sets, so editing or deleting history corrects them automatically.
- A **valid** set: `completed_at` set, `is_warmup = 0`, `reps >= 1`, `weight_kg > 0`.
- Only one active workout (`ended_at IS NULL`), enforced by a partial unique index.
- Deleting an exercise with history archives it (`archived = 1`). Nothing may delete history without explicit confirmation.
- Ranks: `ratio = best e1RM / latest bodyweight` against the five thresholds in `src/domain/standards.ts` (per `sex`, per `ranked_key` ∈ bench/squat/deadlift/ohp/row), times the exercise's factor. Levels have three divisions (`STEP_NAMES`). The overall rank is the mean of the five main lifts only. Never compute with missing bodyweight or sex: return the `missing_*` view instead (no `NaN`/`Infinity`).
- No network at runtime; the app must work fully in airplane mode.
