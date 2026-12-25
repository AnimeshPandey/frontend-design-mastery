# Contributing

## Rules

1. Node 20+, TypeScript strict. Prefer no new runtime dependencies.
2. Chapter demos must be deterministic (inject clock / rng / fake network).
3. README demo output must match `npx tsx <chapter>/demo.ts`: enforced by `npm run check:readme`.
4. `challenges.test.ts` must **fail** on clean `main`.
5. No React, Vue or Svelte anywhere. Chapters 29-31 model React behaviour in plain TypeScript.
6. ~100-180 lines per implementation file when possible.
7. Every chapter README meets the contract in `npm run check:contract`: the ten sections in order, eight interview questions each with a `*Hint:*` and a `*Follow-up:*`, at least four red flags, at least three primary-source links, two challenges that name the functions their tests import, a `> Level: L4 · Part 6 · Builds on: 03, 25` line under the title, and a `**Model limits:**` line in Trade-offs saying what the model leaves out.
8. Chapters import only `lib/*` (and, for chapter 13, chapters 01 and 08); designs import chapters; nothing imports a design. Enforced by `npm run check:imports`.

## Chapter shape

```text
chapters/part-PP/NN-kebab-name/
  README.md
  diagram.svg
  <name>.ts
  demo.ts
  <name>.test.ts
  challenges.test.ts
  # optional: <name>.lab.spec.ts + labs/fixtures (soft CI)
```

`PP` is the part number from the README's Level line; `npm run check:contract` fails if the folder and the Level line disagree. `npm run new:chapter -- NN slug --part PP` creates the folder with its diagram.

Diagrams: `npm run new:chapter -- … --boxes "a,b,c"` draws `diagram.svg` from `scripts/diagram.ts`, embedded in "How it works" as `![Diagram: a, then b, then c](diagram.svg)`. To change a diagram's boxes, redraw it with `diagramSvg` and update the alt text; `npm run check:contract` fails if either differs.

Browser labs (`npm run labs`) are optional and must not become the only proof of a claim. They run on Chromium, Firefox and WebKit; where engines differ by design, assert per engine with the `browserName` fixture.

## PR checklist

- [ ] Falsifiable RESULT in the demo
- [ ] README output synced
- [ ] Unit tests pass; challenges still fail
- [ ] Flashcards regenerated (`npm run flashcards`) and quiz updated if interview Qs changed
- [ ] `npm run check:contract` and `npm run check:imports` pass
- [ ] `npm run ci` green
