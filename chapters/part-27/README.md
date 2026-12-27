# Part 27: TypeScript

Chapters 144 to 147. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The demos run the TypeScript 7 compiler over the chapter's own code, through [`lib/typecheck.ts`](../../lib/typecheck.ts), so what a demo's output says does or does not compile comes from the compiler. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 144 | [144 · Inference and Generics](144-inference-and-generics/) | with loose signatures the compiler rejects 0 of 8 wrong calls, with generic signatures all 8 and no correct one; without `NoInfer` the typo `dsc` becomes part of the type. |
| 145 | [145 · Narrowing and Discriminated Unions](145-narrowing-and-discriminated-unions/) | three fields allow 8 shapes, 4 contradictory, a tagged union 4 and 0; a new state raises 2 compile errors with the union and 0 with a flag; `!!id` does not narrow an array where `!== undefined` does. |
| 146 | [146 · Variance and Assignability](146-variance-and-assignability/) | 3 of 7 buggy assignments compile under strict mode; a narrower handler is rejected as a function property and accepted as a method; the accepted array write ends in `d.bark is not a function`. |
| 147 | [147 · Types at the Runtime Boundary](147-types-at-the-runtime-boundary/) | with `as Order` all 6 bad payloads get in, 4 throw later and 2 render without an error (`012 units`); a schema rejects all 6 and names the field. |
