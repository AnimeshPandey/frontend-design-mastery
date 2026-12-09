# Agent notes — frontend-design-mastery

This repository teaches **frontend system design** by running small TypeScript demos that print falsifiable metrics (not slogans).

## How to help without breaking pedagogy

1. Keep chapter demos deterministic (inject `Clock` / `Rng` / `FakeNetwork`).
2. Never commit passing `challenges.test.ts` solutions on `main`.
3. After changing a demo, update the README `<!-- demo-output:start -->` block and run `npm run check:readme`.
4. No React/Vue in chapters `01`–`28` and `32`–`41`. React is allowed only in planned chapters `29`–`31`.
5. Prefer extending `lib/` over adding dependencies.

## Discovery

Humans and agents should start at `START_HERE.md`. Full curriculum roadmap: `STUDY_PLAN.md`. Spec drafts may live outside the repo under `~/Desktop/Codebases/claude/frontend-design-mastery/`.
