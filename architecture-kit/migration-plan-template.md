# Migration plan: <from> → <to>

- **Owner:** <team>
- **Start / target end:** YYYY-MM-DD / YYYY-MM-DD
- **Status page:** <link to the live tracker>

## Why

The measured problem the migration solves, and the outcome that ends it. If the end state cannot be stated in one sentence, the scope is not settled.

## Inventory

Everything that has to move, with size and traffic, generated from the code rather than written by hand.

| Unit (route, package, endpoint) | Owner | Traffic share | Effort | Depends on | Risk |
|---------------------------------|-------|---------------|--------|------------|------|

## Strategy

- **Shape:** strangler by route, branch by abstraction, parallel run, or big bang, and why (chapter 67).
- **Order:** busiest first, easiest first, or dependency order, and why. Shared pieces (layouts, sign-in, design tokens) move before the units that need them.
- **Work in flight:** the most units migrating at once.

## Coexistence

How old and new run side by side: routing layer, shared session and cookies, shared styles and navigation, analytics continuity, and how long old assets stay available after each deploy (chapter 49).

## Per-unit rollout

1. Build behind a flag, off by default.
2. Compare old and new on the same inputs where possible (screenshots, outputs, metrics).
3. Canary to a small share of traffic; promote on error rate and vitals, roll back automatically otherwise (chapter 50).
4. Ramp to 100% and keep the old path for one full release.
5. Delete the old code, the flag and its tests.

## Rollback

What a rollback is at each stage (a flag flip, a manifest change, a revert) and who may trigger it without asking.

## Tracking

Units done, in flight and left; traffic share on the new system; incidents caused; old code remaining. Reviewed weekly.

## Done means

No traffic reaches the old system for a full release cycle, its code, flags, build and CI jobs are removed, and the inventory is empty.
