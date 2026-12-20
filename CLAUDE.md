# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project state

The repo currently holds only `PLAN.md` (in European Portuguese): the full spec for a personal, offline, single-user Android gym-logging app (Liftoff-style), built as Expo + TypeScript + SQLite. `PLAN.md` is the source of truth: its function signatures are contracts between tasks and must not be renamed. Update this file as the project takes shape (Task 1 creates the actual scripts).

## How to work here

- Implement `PLAN.md` tasks **in order, one at a time**; never write code for a later task early. Stop after Tasks 3, 8, 13 and 14 to show the user what works.
- Per-task cycle: write the listed tests and see them fail for the right reason → implement the minimum → `npm test` and `npx tsc --noEmit` → small commit, imperative English message.
- If an ambiguity changes what the user sees in the app, ask. Otherwise decide and record it in `DECISIONS.md`. Where an Expo/library API differs from the plan, follow current official docs and note the difference in `DECISIONS.md`.
- Out-of-scope ideas go to an "Ideias" list in `DECISIONS.md`, not into code.
- Dependencies: only those in the plan's Stack section plus `expo-sharing`, `expo-document-picker`, `expo-file-system`, `expo-keep-awake`. Anything else must be justified in `DECISIONS.md`.
- Never invent exercise data; use only what is copied from `yuhonas/free-exercise-db` into `assets/exercises.json`.
- Language: UI text in European Portuguese only. Identifiers, comments and commits in English.
- The user codes in Python and web: keep code simple and readable.

## Commands (planned, defined in Task 1)

```
npm test                      # jest-expo
npx jest tests/domain/e1rm.test.ts   # single test file
npx jest -t "name of test"    # single test by name
npx tsc --noEmit              # typecheck (also exposed as npm run typecheck)
npx expo start                # dev in Expo Go (switch to a dev build if a module requires it)
npx expo-doctor
eas build -p android --profile preview   # APK
npx expo export -p web        # web build for Vercel (optional Task 14)
```

## Architecture

- **`src/domain/`**: pure TypeScript, **no `react-native` imports**. e1RM (Epley, `r <= 12`, else `null`; rounded to 0.1 kg), volume, PR detection, rank standards/scoring, `parseDecimal` (accepts `,` and `.`), `toLisbonDate`.
- **`src/db/`**: `Db` interface (`run/all/get/transaction`) with an `expo-sqlite` adapter; hand-written SQL; migrations via `PRAGMA user_version`; foreign keys on. Repositories in `src/db/repos/` take a `Db` as their first argument. Tests use `better-sqlite3` in-memory behind the same interface (`tests/helpers/memoryDb.ts` → `createMemoryDb()`). Web (Task 14) adds `createWebDb()` behind the same interface; repos and migrations must not change.
- **`src/state/activeWorkout.ts`**: zustand is only a cache. Every mutation writes to SQLite **before** updating the store, so a killed app resumes exactly via `getActiveWorkout`.
- **`src/services/`**: `restTimer.ts` stores an absolute `endsAt` (ms epoch) in `settings.rest_ends_at` plus a local notification, never a decrementing counter. `backup.ts` handles JSON backup (v1, import is all-or-nothing in one transaction) and CSV.
- **`app/`**: expo-router screens; they only wire domain + repos together. The active workout screen (`app/workout/[id].tsx`) is the core and must be fast one-handed.
- **`tests/`** mirrors `src/` (`tests/domain`, `tests/db`, `tests/services`, `tests/ui`).

## Data invariants

- 8 tables (see PLAN.md "Modelo de dados"). UUID text ids generated in the app. Dates are ISO 8601 UTC in the DB, shown in `Europe/Lisbon`. Weights in kg as `REAL`, reps as integers.
- PRs and ranks are **never stored**: always computed from sets, so editing or deleting history corrects them automatically.
- A **valid** set: `completed_at` set, `is_warmup = 0`, `reps >= 1`, `weight_kg > 0`.
- Only one active workout (`ended_at IS NULL`), enforced by a partial unique index.
- Deleting an exercise with history archives it (`archived = 1`). Nothing may delete history without explicit confirmation.
- Ranks: `ratio = best e1RM / latest bodyweight` against the five thresholds in `src/domain/standards.ts` (per `sex`, per `ranked_key` ∈ bench/squat/deadlift/ohp/row). Never compute with missing bodyweight or sex: return the `missing_*` view instead (no `NaN`/`Infinity`).
- No network at runtime; the app must work fully in airplane mode.
