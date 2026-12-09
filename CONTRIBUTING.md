# Contributing

## Rules

1. Node 20+, TypeScript strict. Prefer no new runtime dependencies.
2. Chapter demos must be deterministic (inject clock / rng / fake network).
3. README demo output must match `npx tsx <chapter>/demo.ts` — enforced by `npm run check:readme`.
4. `challenges.test.ts` must **fail** on clean `main`.
5. No React/Vue/Svelte in core chapters (see AGENTS.md for the React-pack exception).
6. ~100–180 lines per implementation file when possible.

## Chapter shape

```text
NN-kebab-name/
  README.md
  <name>.ts
  demo.ts
  <name>.test.ts
  challenges.test.ts
```

## PR checklist

- [ ] Falsifiable RESULT in the demo
- [ ] README output synced
- [ ] Unit tests pass; challenges still fail
- [ ] `npm run ci` green
