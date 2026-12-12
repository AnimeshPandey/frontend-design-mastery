# Agent notes: frontend-design-mastery

This repository teaches **frontend system design** by running small TypeScript demos that print falsifiable metrics (not slogans).

## How to help without breaking pedagogy

1. Keep chapter demos deterministic (inject `Clock` / `Rng` / `FakeNetwork`).
2. Never commit passing `challenges.test.ts` solutions on `main`.
3. After changing a demo, update the README `<!-- demo-output:start -->` block and run `npm run check:readme`.
4. No React, Vue or Svelte in any chapter. Chapters `29` to `31` model React behaviour in plain TypeScript.
5. Prefer extending `lib/` over adding dependencies.
6. Interview questions live in each chapter README as `*Hint:*` and `*Follow-up:*` items; run `npm run flashcards` to regenerate the flashcards from them.
7. Run `npm run check:contract` and `npm run check:imports` before you finish.

## Discovery

Humans and agents should start at `docs/START_HERE.md`. Full curriculum roadmap: `docs/STUDY_PLAN.md`.

## Layout

Chapters live in `chapters/part-PP/NN-slug/` (each part folder has a README listing its chapters); worked designs in `designs/`; mocks in `interviews/`; study docs in `docs/`; shared helpers in `lib/`; tooling in `scripts/` (`scripts/paths.ts` lists the chapters). Run a demo with `npm run demo -- NN`.
