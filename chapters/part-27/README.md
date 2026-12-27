# Part 27: TypeScript

Chapters 144 to 151. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The demos run the TypeScript 7 compiler over the chapter's own code, through [`lib/typecheck.ts`](../../lib/typecheck.ts), so what a demo's output says does or does not compile comes from the compiler. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 144 | [144 · Inference and Generics](144-inference-and-generics/) | with loose signatures the compiler rejects 0 of 8 wrong calls, with generic signatures all 8 and no correct one; without `NoInfer` the typo `dsc` becomes part of the type. |
| 145 | [145 · Narrowing and Discriminated Unions](145-narrowing-and-discriminated-unions/) | three fields allow 8 shapes, 4 contradictory, a tagged union 4 and 0; a new state raises 2 compile errors with the union and 0 with a flag; `!!id` does not narrow an array where `!== undefined` does. |
| 146 | [146 · Variance and Assignability](146-variance-and-assignability/) | 3 of 7 buggy assignments compile under strict mode; a narrower handler is rejected as a function property and accepted as a method; the accepted array write ends in `d.bark is not a function`. |
| 147 | [147 · Types at the Runtime Boundary](147-types-at-the-runtime-boundary/) | with `as Order` all 6 bad payloads get in, 4 throw later and 2 render without an error (`012 units`); a schema rejects all 6 and names the field. |
| 148 | [148 · Conditional and Mapped Types](148-conditional-and-mapped-types/) | a URL builder typed `string` rejects 0 of 5 wrong calls, a path type read from the route rejects 5 of 5; a path known only at run time is not checked. |
| 149 | [149 · Type-Check Performance](149-type-check-performance/) | skipping library checks takes an empty browser program from 28,192 types to 85 and also silences your own `.d.ts` files; a template of 125,000 combinations does not compile. |
| 150 | [150 · Migrating to TypeScript 6 and 7](150-migrating-to-typescript-6-and-7/) | on an old `tsconfig` TypeScript 5 builds and TypeScript 7 refuses 5 settings; with the notes applied 7.1 builds it and still writes CommonJS. |
| 151 | [151 · Types for Published Packages](151-types-for-published-packages/) | one shared `.d.ts` types ES module users and fails CommonJS users on `node18`; 4 of 6 small releases break a consumer, including ones that only add. |
