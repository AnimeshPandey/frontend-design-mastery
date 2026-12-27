# Fact check of Part 27: TypeScript

Every checkable claim in chapters 144 to 147 (README, interview questions, quiz, and what the code says it does), with their rows in the glossary, cheat sheet, READMEs, changelog and `lib/typecheck.ts`, checked in December 2026 against a primary source or by running it: the demos, the tests, and throwaway probes compiled with TypeScript 7.1.2 and 5.9.3. Verdicts: **correct** (the source says it), **fixed** (it was wrong; the Change column gives the replacement), **tightened** (roughly right; the Change column makes it exact), **softened** (not verifiable), **matches demo** (a number or statement checked against the demo output or the code). Release-wide items are listed under 144.

152 claims checked: 67 correct, 19 fixed, 27 tightened, 0 softened, 39 match the demo.

The Change column records what was recommended. Every change was applied before the part was published, including the reference solutions on the `solutions` branch.

## 144 · Inference and Generics

50 claims checked: 21 correct, 8 fixed, 9 tightened, 0 softened, 12 match the demo.

| # | Claim | Where | Source | Verdict | Change |
|---|---|---|---|---|---|
| 1 | A handler listening for `saved` never hears `emit("save")`, with no error anywhere | The problem | inference-and-generics.ts:22-35 (`createLooseEmitter` takes any string) | matches demo | none |
| 2 | "Each helper is typed with `string` or `any`, so the compiler has nothing to compare a call against" | The problem | inference-and-generics.ts:50 (`looseSelect` is generic, `V extends string`) | fixed | "Each helper is typed too loosely (with `string`, `any`, or a generic that lets a wrong value join the type), so the compiler has nothing to compare a call against." |
| 3 | Loose signatures reject 0 of 8 wrong calls, generic ones 8 of 8 and no correct one | The problem; RESULT; demo table; docs/CHEATSHEET.md | demo output | matches demo | none |
| 4 | The caller writes no extra annotation except the event map | The problem | demo.ts:36 | matches demo | none |
| 5 | `T` comes from the rows, `K` from the key, and `pluck(rows, "name")` is `string[]` | How it works | [Handbook: Generics](https://www.typescriptlang.org/docs/handbook/2/generics.html); demo [2/3] | matches demo | none |
| 6 | `loosePluck` returns `any[]`, assignable to `number[]` | How it works | demo output | matches demo | none |
| 7 | `emit("save")`, a string id and `p.uuid` each fail with the event map | How it works | scratch compile (TS 7.1.2 and 5.9.3) (TS2345, TS2322, TS2339) | correct | none |
| 8 | The typed emitter reuses the untyped one: types are a contract at the edge | How it works | inference-and-generics.ts:37-47 | matches demo | none |
| 9 | `looseSelect(["asc","desc"], "dsc")` compiles and `V` gains `"dsc"` | How it works; quiz 2 | demo [2/3] (`typo`); [TS 5.4: NoInfer](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-4.html) | matches demo | none |
| 10 | `NoInfer<V>` (5.4) leaves only `options` to decide `V` | How it works | [TS 5.4: NoInfer](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-4.html) | correct | none |
| 11 | "An array argument is normally inferred as `string[]`" | How it works; Interview 5 premise | scratch compile (TS 7.1.2 and 5.9.3): `<T extends string>(a: T[])` infers `("a" \| "b")[]`, and `createSelect` in the paragraph above keeps literals | tightened | How it works: "when an array argument is bound to a type parameter as a whole (`<P extends readonly string[]>(paths: P)`), it is normally inferred as `string[]`." Interview 5: "A type parameter bound to a whole array argument infers `string[]` and you need the literals. What are your options?" |
| 12 | A `const` type parameter (5.0) keeps `readonly ["/", "/settings"]`, so `to("/setings")` fails | How it works; quiz 3 | [TS 5.0: const type parameters](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-0.html); demo [2/3] | correct | none |
| 13 | `Record<string, string>` forgets the keys, so `annotatedTheme.primry` compiles | How it works | demo output | matches demo | none |
| 14 | `satisfies` (4.9) runs the check and keeps the inferred type | How it works; Interview 4; quiz 4 | [TS 4.9: satisfies](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html) | correct | none |
| 15 | README output block and inferred-type table match the demo | Run it | demo output | matches demo | none |
| 16 | Each type parameter should appear at least twice | Trade-offs; Red flags 1 | [Handbook: Type Parameters Should Appear Twice](https://www.typescriptlang.org/docs/handbook/2/functions.html#type-parameters-should-appear-twice) | correct | none |
| 17 | "A parameter used once constrains nothing" | Trade-offs | [Handbook: Type Parameters Should Appear Twice](https://www.typescriptlang.org/docs/handbook/2/functions.html#type-parameters-should-appear-twice) ("strongly reconsider"); a constrained parameter used once still constrains its argument | tightened | "A parameter used once relates nothing to anything and is often an `any` with better manners." |
| 18 | `createEmitter` delivers any payload from JSON, `postMessage` or an `any` | Trade-offs; Interview 8 | [Handbook: Type assertions](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#type-assertions); inference-and-generics.ts:44 | correct | none |
| 19 | Eight wrong calls across five helpers, one mistake each | Model limits | demo.ts:18-58 | matches demo | none |
| 20 | TypeScript 6.0 made `strict` the default | Model limits | [Announcing TypeScript 6.0](https://devblogs.microsoft.com/typescript/announcing-typescript-6-0/) | correct | none |
| 21 | "Without `strictNullChecks` several of these results change" | Model limits | scratch compile (TS 7.1.2 and 5.9.3): with `--strictNullChecks false` and with `--strict false` the generic set still rejects 8 and the loose set 0 | fixed | "The compiler runs with `strict` on, which TypeScript 6.0 made the default. These eight verdicts are the same with it off, so they do not show what `strict` itself catches." |
| 22 | `get<T, K extends keyof T>(obj: T, key: K): T[K]` | Interview 1 hint | [Handbook: Generics](https://www.typescriptlang.org/docs/handbook/2/generics.html) | correct | none |
| 23 | Both arguments are inference sites; before 5.4 a second type parameter did the job | Interview 2 | [TS 5.4: NoInfer](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-4.html) | correct | none |
| 24 | Explicit type arguments when nothing at the call site carries the information | Interview 3 hint | [Handbook: Generics](https://www.typescriptlang.org/docs/handbook/2/generics.html) | correct | none |
| 25 | A `const` type parameter or `as const` keeps the literals | Interview 5 hint | [TS 5.0: const type parameters](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-0.html) | correct | none |
| 26 | A `const` parameter with a mutable constraint still infers a mutable type | Interview 5 follow-up | scratch compile (TS 7.1.2 and 5.9.3): `<const T extends string[]>` infers mutable `["a","b","c"]` | correct | none |
| 27 | Compile probes or `@ts-expect-error` test a type | Interview 6 hint | challenges.test.ts; lib/typecheck.ts `score` | correct | none |
| 28 | `groupBy` and `createStore` challenge descriptions | Challenges | scratch solutions pass 4 of 4; all fail on the clean tree | matches demo | none |
| 29 | The handbook, release note and "Creating types from types" links support their labels | How it's done; Go further | [Handbook: Generics](https://www.typescriptlang.org/docs/handbook/2/generics.html); [Type inference](https://www.typescriptlang.org/docs/handbook/type-inference.html); [TS 5.4: NoInfer](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-4.html); [TS 5.0: const type parameters](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-0.html); [TS 4.9: satisfies](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html); [Creating types from types](https://www.typescriptlang.org/docs/handbook/2/types-from-types.html) (all HTTP 200) | correct | none |
| 30 | TypeScript 7.1 ships the compiler API that `lib/typecheck.ts` uses | How it's done | [Announcing TypeScript 7.1](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/) (`typescript/sync`) | correct | none |
| 31 | Reference solutions are on the solutions branch | Challenges (144 to 147) | all four links return HTTP 404; `origin/solutions` has no `chapters/part-27` | fixed | Text stays. Push reference solutions for 144 to 147 to the `solutions` branch before publishing. |
| 32 | Chapter 68 and chapter 43 cross-references (a typed `signal<T>`) | Go further | chapters/part-16/68 README; chapters/part-13/43 reactivity-models.ts:6 | correct | none |
| 33 | "the caller writes no annotations and still gets checked" | inference-and-generics.ts header comment | `createEmitter<Events>` needs the event map | tightened | "so the caller writes no annotations beyond the event map and still gets checked." |
| 34 | "the caller writes no types and still gets errors" | demo.ts [3/3] line; README output block | demo.ts:36 passes `<{ saved: { id: number } }>` | tightened | "A generic signature moves the check to the call site: apart from the event map, the caller writes no types and still gets errors." |
| 35 | `satisfies` "checks them and keeps them" (the keys) | inference-and-generics.ts comment 5 | `Record<string, string>` accepts any string key; it checks the values | tightened | "an annotation forgets the keys, `satisfies` checks the values and keeps the keys." |
| 36 | "over a few in-memory files" | lib/typecheck.ts header | lib/typecheck.ts:39-43 writes the files to a `mkdtemp` directory | fixed | "Run the real TypeScript 7 compiler over a few files given as strings." |
| 37 | `strict` is on unless turned off; a later flag wins | lib/typecheck.ts comments | scratch compile (TS 7.1.2): `--strict true --strict false` reports no null error | correct | none |
| 38 | 147 chapters, 27 parts, 38 mocks, 588 quiz questions, 1176 flashcards | CHANGELOG.md v3.3.0; START_HERE.md; llms.txt | counted: 147 folders, 27 parts, 38 mock files, 588 entries, 1176 TSV rows | correct | none |
| 39 | "The repository's own type check stays on TypeScript 5" | CHANGELOG.md v3.3.0 | `node_modules/.bin/tsc` here points to `typescript7`; `npm install` on a clone that already had TS 5 relinks `tsc` to 7.1.2; a fresh `npm ci` links 5.9.3. Both compilers pass today | fixed | Keep the sentence and change package.json: `"typecheck": "node node_modules/typescript/bin/tsc --noEmit"`. |
| 40 | Version v3.3.0 has a matching package version | package.json; CHANGELOG.md | package.json says 3.2.0; the 3.2.0 release commit bumped it | tightened | `"version": "3.3.0"` in package.json and package-lock.json. |
| 41 | `concepts.json` category, five glossary entries, week 23, track, short track, goal row | CHANGELOG.md v3.3.0 | git diff | correct | none |
| 42 | Flashcards "(1144)" | README.md, quiz and flashcards line | flashcards TSV has 1176 rows | fixed | "(1176)" |
| 43 | "22 weeks, ten tracks" | docs/STUDY_PLAN.md heading | the same file now has week 23 and a TypeScript track | fixed | "# Study plan (23 weeks, eleven tracks)" |
| 44 | "Each track assumes the one before it" (TypeScript would assume Security architecture) | docs/STUDY_PLAN.md | chapter 144 builds on 68, which is in the Architect track | tightened | Add to the list of exceptions: "and the TypeScript track needs only Foundations and Architect". |
| 45 | "every \"compiles\" and \"does not compile\" on these pages was checked" | chapters/part-27/README.md | no demo or test checks the interview or quiz verdicts or weak type detection; two interview answers were wrong (145 Q4, 146 Q4) | fixed | "The demos run the TypeScript 7 compiler over the chapter's own code, through [`lib/typecheck.ts`](../../lib/typecheck.ts), so what a demo's output says does or does not compile comes from the compiler." |
| 46 | "with `any` or `string` the compiler rejects 0 of 8 wrong calls" | part-27 README and README.md, row 144 | the sort select's loose signature is a generic | tightened | "with loose signatures the compiler rejects 0 of 8 wrong calls, ..." |
| 47 | Without `NoInfer` the typo `dsc` becomes part of the type | part-27 README and README.md, row 144 | demo output | matches demo | none |
| 48 | Quiz 1: correct option true, three others false | quiz 144 | scratch compile (TS 7.1.2 and 5.9.3) | correct | none |
| 49 | "K is limited to T's own keys" | quiz 144 Q1 explanation | `keyof T` includes inherited members, such as class methods | tightened | "K is limited to the keys of T, so T[K][] follows from the call with no annotation." |
| 50 | Quiz 2, 3, 4: correct options true, others false | quiz 144 | [TS 5.4: NoInfer](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-4.html); [TS 5.0: const type parameters](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-0.html); [TS 4.9: satisfies](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html) | correct | none |

## 145 · Narrowing and Discriminated Unions

37 claims checked: 16 correct, 6 fixed, 5 tightened, 0 softened, 10 match the demo.

| # | Claim | Where | Source | Verdict | Change |
|---|---|---|---|---|---|
| 1 | Success, failure, retry leaves loading, old rows and old error together | The problem | demo output | matches demo | none |
| 2 | Which one shows depends on "the order of three `if` statements" | The problem | `looseView` has two `if` statements and a ternary | tightened | "depends on the order of the checks in the view." |
| 3 | 8 combinations, 4 contradictory | The problem; table; RESULT | demo output (the union row's 4 and 0 are constants in demo.ts) | matches demo | none |
| 4 | Definition of a discriminated union | How it works; docs/GLOSSARY.md | [Handbook: Narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html) | correct | none |
| 5 | "a loading state with an old error cannot be written" | How it works | scratch compile (TS 7.1.2 and 5.9.3): a fresh literal is rejected, but the same object through a variable, or `{ ...success, status: "error", error }`, compiles | tightened | "so a loading state with an old error cannot be written as a literal, and no check on `status` lets code read both." |
| 6 | Checking the tag narrows, so `data` needs no `?.` or `!` | How it works | [Handbook: Narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html); the file compiles | correct | none |
| 7 | `reduce` returns a whole new state; `looseReduce` ends with all three set | How it works; quiz 1 | demo output | matches demo | none |
| 8 | Only `never` can be passed as `never` | How it works; Interview 2 | scratch compile (TS 7.1.2 and 5.9.3): even `any` is rejected | correct | none |
| 9 | A `refreshing` state raises errors in `view` and `canRefresh` | How it works; table | scratch compile (TS 7.1.2) (the two `assertNever(state)` lines) | matches demo | none |
| 10 | With the flag, "both views keep compiling" | How it works | narrowing-and-discriminated-unions.ts has one loose view (`looseView`); the other loose consumer is `looseReduce` | fixed | "Add a `refreshing` boolean to the loose type and it points at 0: `looseReduce` and `looseView` keep compiling and quietly ignore it." |
| 11 | Since 5.5 `filter((id) => id !== undefined)` is `number[]` | How it works | [TS 5.5: inferred type predicates](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-5.html); demo [3/3] | matches demo | none |
| 12 | For `!!id` "the check says nothing certain about the type" | How it works | [TS 5.5: inferred type predicates](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-5.html): a true result does prove `number`; only the false branch proves nothing | tightened | "when it returns false, `id` may be `undefined` or the number 0, so a false result proves nothing, and an inferred predicate has to hold both ways." |
| 13 | `isUserByShape` is believed and then throws; `isUser` rejects | How it works | demo [3/3]; [TS 5.5: inferred type predicates](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-5.html) | matches demo | none |
| 14 | A cancel event raises 2 errors | demo table | scratch compile (TS 7.1.2): one in `looseReduce`, one in `reduce` | matches demo | none |
| 15 | `assertNever` throws at run time: right for own events, wrong for newer server values | Trade-offs; Interview 2 follow-up | narrowing-and-discriminated-unions.ts:13-15 | correct | none |
| 16 | No caching, cancellation or stale handling; chapter 08 covers the race | Model limits | chapters/part-02/08 README | correct | none |
| 17 | This file has "two exhaustive switches and two reducers" | Model limits | three switches end in `assertNever` (`reduce`, `view`, `canRefresh`), and `reduce` is one of the two reducers | fixed | "The counts are for this file: a new state reaches its two switches over `Request`, and a new event reaches its two reducers; a real codebase has more consumers, which raises the number for the union and leaves the flag at zero." |
| 18 | Narrowing handbook covers `typeof`, `in`, predicates, discriminated unions, `never` | How it's done | [Handbook: Narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html) | correct | none |
| 19 | TS 5.5 notes explain when a callback narrows | How it's done | [TS 5.5: inferred type predicates](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-5.html) | correct | none |
| 20 | React docs: avoid contradictions with a status value instead of two booleans | How it's done | [react.dev: Choosing the state structure](https://react.dev/learn/choosing-the-state-structure#avoid-contradictions-in-state) | correct | none |
| 21 | XState docs link covers state machines and statecharts | How it's done | [Stately docs](https://stately.ai/docs/state-machines-and-statecharts) (HTTP 200) | correct | none |
| 22 | Eight combinations, several meaningless | Interview 1 hint | demo output | matches demo | none |
| 23 | A discriminant's type "is a literal (or a set of literals)" in every member | Interview 3 hint | [TS 3.2: non-unit types as union discriminants](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-2.html); scratch compile (TS 7.1.2): `{error: null; data: string} \| {error: Error; data: null}` narrows on `error` | fixed | "*Hint:* Every member has it, and at least one gives it a literal type (`null` and `undefined` count), so comparing it rules members in or out." |
| 24 | `filter(Boolean)` fails to narrow because "a false result does not prove the value was nullish" | Interview 4 hint | scratch compile (TS 7.1.2 and 5.9.3): `filter(Boolean)` does not narrow `({a: number} \| undefined)[]` either, while `filter(v => !!v)` does. `Boolean` is declared `<T>(value?: T): boolean` in lib.es5.d.ts, not a predicate; [TS 5.5: inferred type predicates](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-5.html) | fixed | "*Hint:* `Boolean` is a declared function that returns `boolean`, not a predicate, and the compiler infers predicates only from a function body. `x => !!x` narrows objects, but not numbers or strings, since 0 and `""` are falsy too." |
| 25 | The compiler does not check a guard's body against its claim | Interview 5 hint; quiz 4 | [TS 5.5: inferred type predicates](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-5.html) ("no safer than a type assertion") | correct | none |
| 26 | The tag check survives a `data` of `0`, `""` "or an empty list" | Interview 6 hint | `Boolean([])` is `true`, so `if (state.data)` already handles an empty list | fixed | "*Hint:* The tag says what you mean and survives a `data` of `0`, `""` or `false`." |
| 27 | `default: return state` lets new events compile unhandled | Interview 7 hint | [Handbook: Narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html) | correct | none |
| 28 | A union says what can exist, a machine what can follow what | Interview 8 hint | [Stately docs](https://stately.ai/docs/state-machines-and-statecharts) | correct | none |
| 29 | `reduceUpload` and `isAccount` challenge descriptions | Challenges | scratch solutions pass 4 of 4 | matches demo | none |
| 30 | "Reaching this line means a case was forgotten, and the compiler says so before the code runs" | comment on `assertNever` | the test reaches it with `as never`: a value outside the types also gets there | tightened | "A forgotten case is a compile error here; at run time, reaching this line means a value broke its type." |
| 31 | The other code comments (two models, guard is a promise) | narrowing-and-discriminated-unions.ts | code; [TS 5.5: inferred type predicates](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-5.html) | correct | none |
| 32 | Row numbers: 8 and 4, 4 and 0, 2 and 0, `!!id` | part-27 README; README.md; docs/CHEATSHEET.md | demo output | matches demo | none |
| 33 | A true result of a predicate narrows the argument | docs/GLOSSARY.md, type predicate | [TS 5.5: inferred type predicates](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-5.html) (predicates are "if and only if") | tightened | "A true result narrows the argument to that type and a false result rules it out. The compiler trusts one you write by hand without checking the body against it." |
| 34 | A union tagged by status "can never hold rows together with an error"; "no value can be typed as having both" | quiz 145 Q1 question and explanation | scratch compile (TS 7.1.2 and 5.9.3): a variable or a spread holding both is assignable to `Request` | fixed | Question: "Why can code never read both rows and an error from one request modelled as a union tagged by status?" Explanation: "Success declares data and error declares error, so after checking status only one can be read, and a literal with both is rejected." |
| 35 | Quiz 2: build error at the unhandled switch; others false | quiz 145 | scratch compile (TS 7.1.2) | correct | none |
| 36 | Quiz 3: false result does not prove `undefined`; others false | quiz 145 | [TS 5.5: inferred type predicates](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-5.html); `filter` has a predicate overload | correct | none |
| 37 | Quiz 4: the declared predicate is trusted; others false | quiz 145 | [TS 5.5: inferred type predicates](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-5.html) | correct | none |

## 146 · Variance and Assignability

34 claims checked: 18 correct, 3 fixed, 6 tightened, 0 softened, 7 match the demo.

| # | Claim | Where | Source | Verdict | Change |
|---|---|---|---|---|---|
| 1 | A `Dog[]` passed as `Animal[]` gets a cat pushed into it | The problem | demo output | matches demo | none |
| 2 | The next call throws `TypeError: bark is not a function` | The problem; demo [3/3]; part-27 README; README.md row 146 | Node 24 throws `TypeError: d.bark is not a function`; demo.ts:54 types the message in by hand | fixed | demo.ts: `` outcome = error instanceof Error ? `${error.constructor.name}: ${error.message}` : "other error"; ``. README: `TypeError: d.bark is not a function` (problem and output block). Both tables: "ends in `d.bark is not a function`". |
| 3 | The file type-checked under `strict`; method callbacks have a similar hole | The problem | scratch compile (TS 7.1.2 and 5.9.3); [TSConfig: strictFunctionTypes](https://www.typescriptlang.org/tsconfig/strictFunctionTypes.html) | correct | none |
| 4 | 3 of 7 buggy assignments accepted | The problem; table; RESULT; README rows; docs/CHEATSHEET.md | demo output | matches demo | none |
| 5 | Covariance, contravariance and invariance as explained | How it works; Interview 2 | [TS 4.7: variance annotations](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-7.html); [Handbook: Type compatibility](https://www.typescriptlang.org/docs/handbook/type-compatibility.html) | correct | none |
| 6 | Arrays are covariant; `readonly Animal[]` removes the write | How it works | scratch compile (TS 7.1.2 and 5.9.3) (TS4104 on readonly to mutable) | correct | none |
| 7 | `strictFunctionTypes` checks function properties, not methods; off, the property accepts too | How it works; Interview 3; quiz 2 | [TSConfig: strictFunctionTypes](https://www.typescriptlang.org/tsconfig/strictFunctionTypes.html); demo [2/3] | matches demo | none |
| 8 | The method exemption is deliberate, because of class hierarchies including DOM types | How it works | [TSConfig: strictFunctionTypes](https://www.typescriptlang.org/tsconfig/strictFunctionTypes.html) | correct | none |
| 9 | `in` and `out` state variance (4.7) | How it works; quiz 4 | [TS 4.7: variance annotations](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-7.html) | correct | none |
| 10 | Annotations are "a claim it verifies ... not a way to change the rules" | How it works | scratch compile (TS 7.1.2 and 5.9.3): `P<in out T>` rejects `P<Dog>` to `P<Animal>`, which the unannotated type allows; [Handbook: Variance annotations](https://www.typescriptlang.org/docs/handbook/2/generics.html#variance-annotations) | tightened | "The compiler measures variance itself, so write an annotation only to state what is already true. It rejects one that is too lenient, but accepts one stricter than needed, which then rejects assignments that would otherwise pass." |
| 11 | A misspelt option in a literal is rejected by the excess property check | How it works | scratch compile (TS 7.1.2 and 5.9.3) (TS2353) | correct | none |
| 12 | Through a variable with `timeoutMs` it passes and `retries` takes its default | How it works | variance-and-assignability.test.ts | matches demo | none |
| 13 | "Had the variable shared no property at all" weak type detection rejects it | How it works | [TS 2.4: weak type detection](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-2-4.html#weak-type-detection); scratch compile (TS 7.1.2 and 5.9.3): `const o = {}; withOptions(o)` compiles | tightened | "Had the variable had properties and none in common with the all-optional `Options`, weak type detection would have rejected it." |
| 14 | Sound rules would reject ordinary code such as passing `Dog[]` to a reader typed `Animal[]` | Trade-offs | [Handbook: Type compatibility](https://www.typescriptlang.org/docs/handbook/type-compatibility.html) | correct | none |
| 15 | Annotating or `satisfies` at creation lets the excess check see a typo | Trade-offs | scratch compile (TS 7.1.2 and 5.9.3) | correct | none |
| 16 | A function taking a mutable array cannot be handed a readonly one | Trade-offs | scratch compile (TS 7.1.2 and 5.9.3) (TS4104) | correct | none |
| 17 | The demo covers arrays, callbacks, two annotated interfaces and literals | Model limits | demo.ts | matches demo | none |
| 18 | "Verdicts are for the TypeScript version the repository pins" | Model limits | package.json pins two: 5.x and 7.1.2 | tightened | "Verdicts are for TypeScript 7.1.2, which the demo runs." |
| 19 | Handbook, TSConfig, 4.7 notes and typescript-eslint links support their labels | How it's done | [Handbook: Type compatibility](https://www.typescriptlang.org/docs/handbook/type-compatibility.html); [TSConfig: strictFunctionTypes](https://www.typescriptlang.org/tsconfig/strictFunctionTypes.html); [TS 4.7: variance annotations](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-7.html); [method-signature-style](https://typescript-eslint.io/rules/method-signature-style/) (default option is `property`) | correct | none |
| 20 | The TypeScript FAQ answers on bivariance and structural typing | Go further | [FAQ: Type system behavior](https://github.com/microsoft/TypeScript/wiki/FAQ#type-system-behavior) (anchor exists) | correct | none |
| 21 | A push through the wider type reaches `dogs`; `readonly` fixes a reader | Interview 1 | demo output | matches demo | none |
| 22 | `withOptions({ retrys: 1 })` errors, "and passing a variable does not" | Interview 4 question | scratch compile (TS 7.1.2 and 5.9.3): `const o = { retrys: 1 }; withOptions(o)` is TS2559 | fixed | "`withOptions({ retrys: 1 })` errors, but a variable holding `{ retrys: 1, timeoutMs: 5 }` passes. Why?" |
| 23 | Variance annotations document intent and save work on deep types | Interview 5 | [TS 4.7: variance annotations](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-7.html) | correct | none |
| 24 | TypeScript is unsound on purpose | Interview 6 | [Handbook: Type compatibility](https://www.typescriptlang.org/docs/handbook/type-compatibility.html) | correct | none |
| 25 | `Promise<Dog>` is safe as `Promise<Animal>`; `Map` is accepted but unsafe | Interview 7 | scratch compile (TS 7.1.2 and 5.9.3) (both compile) | correct | none |
| 26 | A narrower handler compiles via method syntax or `any` | Interview 8 | [TSConfig: strictFunctionTypes](https://www.typescriptlang.org/tsconfig/strictFunctionTypes.html) | correct | none |
| 27 | `createChannel` description | Challenges | challenges.test.ts:8-18 also requires `subscribe` to return an unsubscribe function | tightened | "a publish and subscribe channel for events of type `E`, where `subscribe` returns a function that unsubscribes, a subscriber that needs a narrower event does not compile, and one that accepts a wider event does." |
| 28 | `sortedByName` description | Challenges | scratch solution passes | matches demo | none |
| 29 | Each pair "differs by one detail that changes the answer" | variance-and-assignability.ts header | `addAnimal` and `names` both accept `Dog[]`; what differs is safety | tightened | "differs by one detail that changes what is safe or what is accepted." |
| 30 | The other code comments (arrays, `readonly`, `in`/`out`, fresh literals) | variance-and-assignability.ts | scratch compile (TS 7.1.2 and 5.9.3); [TS 4.7: variance annotations](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-7.html) | correct | none |
| 31 | Excess property check: fresh literals only | docs/GLOSSARY.md | scratch compile (TS 7.1.2 and 5.9.3) | correct | none |
| 32 | Variance is covariance, contravariance "or neither (invariance)" | docs/GLOSSARY.md | leaves out bivariance, which this chapter teaches; [Handbook: Type compatibility](https://www.typescriptlang.org/docs/handbook/type-compatibility.html) | tightened | "the same direction (covariance), the reverse (contravariance), both directions (bivariance) or neither (invariance)." |
| 33 | Quiz 1, 2, 4: correct options true, others false | quiz 146 | scratch compile (TS 7.1.2 and 5.9.3); [TSConfig: strictFunctionTypes](https://www.typescriptlang.org/tsconfig/strictFunctionTypes.html); [TS 4.7: variance annotations](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-7.html) | correct | none |
| 34 | "An options object with a misspelt retrys compiles when it is passed through a variable" | quiz 146 Q3 question | scratch compile (TS 7.1.2 and 5.9.3): with only `retrys` it is TS2559 | fixed | "An options object with a valid timeoutMs and a misspelt retrys compiles when it is passed through a variable. Why?" |

## 147 · Types at the Runtime Boundary

31 claims checked: 12 correct, 2 fixed, 7 tightened, 0 softened, 10 match the demo.

| # | Claim | Where | Source | Verdict | Change |
|---|---|---|---|---|---|
| 1 | Text quantity renders "012 units" with nothing thrown | The problem; quiz 3 | demo output; checked in Node | matches demo | none |
| 2 | 6 bad payloads get in: 4 throw later, 2 render without error | The problem; RESULT; README rows | demo output | matches demo | none |
| 3 | Types are erased before the program runs | How it works | [Handbook: Type assertions](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#type-assertions) | correct | none |
| 4 | `any` "is assignable to everything" | How it works | scratch compile (TS 7.1.2 and 5.9.3): `any` is not assignable to `never` (TS2322) | tightened | "`JSON.parse` returns `any`, which is assignable to every type but `never`, so ..." |
| 5 | `const n: number = JSON.parse(text)` compiles | How it works | demo [3/3] | matches demo | none |
| 6 | "`object`, `array`, `string` and `number` each return a `Schema<T>`" | How it works | types-at-the-runtime-boundary.ts:17-30: `string` and `number` are schema values, not functions | tightened | "`string` and `number` are each a `Schema<T>`, and `object` and `array` build one from other schemas. Every schema has a `parse` method that either returns a value of type `T` or throws a `ParseError` naming the path, such as `$.items[0].qty`." |
| 7 | The error names the path, such as `$.items[0].qty` | How it works | demo [2/3] | matches demo | none |
| 8 | `Infer<typeof Order>` gives one definition for type and check | How it works; Interview 3 | types-at-the-runtime-boundary.ts:58-63 | correct | none |
| 9 | The error body is rejected at `$.id`; the cast fails on `items` | How it works | demo output | matches demo | none |
| 10 | "Validation costs bytes and CPU time on every payload" | Trade-offs; docs/CHEATSHEET.md | bytes are a bundle cost, not a per-payload one | tightened | README: "Validation costs bundle bytes, plus CPU time on every payload". Cheat sheet: "Bundle bytes, and CPU on every payload". |
| 11 | Unknown fields are ignored | Trade-offs | test "returns only the declared fields" | matches demo | none |
| 12 | Generated types alone check nothing at run time | Trade-offs | [Handbook: Type assertions](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#type-assertions) | correct | none |
| 13 | Four schema types, no optional fields or unions, stops at the first error | Model limits | types-at-the-runtime-boundary.ts | matches demo | none |
| 14 | "Libraries do all of that" (read as including stopping at the first error) | Model limits | [Zod: Basics](https://zod.dev/basics) (`safeParse` reports every issue) | tightened | "Libraries add those and report every error, and many implement the Standard Schema interface so tools can accept any of them." |
| 15 | Many libraries implement Standard Schema | Model limits; How it's done | [Standard Schema](https://standardschema.dev/); Zod's published types declare `~standard` | correct | none |
| 16 | The 4 and 2 split is about these payloads, not a rate | Model limits | demo output | matches demo | none |
| 17 | Zod: schemas with inferred types | How it's done | [zod.dev](https://zod.dev/) | correct | none |
| 18 | MDN covers what `JSON.parse` returns and when it throws | How it's done | [MDN: JSON.parse](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse) | correct | none |
| 19 | Type assertions are removed with no run time check | How it's done; docs/GLOSSARY.md | [Handbook: Type assertions](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#type-assertions) | correct | none |
| 20 | `unknown` "must be narrowed before use" | How it's done | [TS 3.0: unknown](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-0.html#new-unknown-top-type) (narrowing or an assertion) | tightened | "the type that must be narrowed or asserted before use" |
| 21 | `as User` on `res.json()` guarantees "Nothing at run time" | Interview 1 hint | `json()` rejects a body that is not JSON, so only the assertion guarantees nothing | tightened | "*Hint:* Nothing about its shape: `json()` only proves the body was valid JSON, and the assertion is erased." |
| 22 | `unknown` forces a check; `any` turns checking off | Interview 2 hint | [TS 3.0: unknown](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-0.html#new-unknown-top-type) | correct | none |
| 23 | Validate once where data enters; drop or fail by cost; tolerate unknown fields; read the tag first | Interviews 4 to 8 | design advice consistent with the code | correct | none |
| 24 | `optional` challenge description | Challenges | scratch solution passes | matches demo | none |
| 25 | `safeParse`: "parse without throwing" | Challenges | challenges.test.ts requires a `RangeError` from a schema to propagate | fixed | "**`safeParse`**: return bad data as a value instead of throwing; an error that is not a `ParseError` still throws. The result is ..." |
| 26 | Chapter 145 (guards) and chapter 47 (API styles) cross-references | Go further | chapter READMEs | correct | none |
| 27 | Chapter 53 covers "what to do when a dependency sends the wrong thing" | Go further | chapters/part-14/53 README is about failing calls: retry budgets, breakers, error boundaries | fixed | "(client resilience): what to do when a dependency fails" |
| 28 | Code comments (no drift, nothing is checked by `as`) | types-at-the-runtime-boundary.ts | [Handbook: Type assertions](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#type-assertions) | correct | none |
| 29 | `as`: 6 of 6 get in, 2 silently; schema 0 | docs/CHEATSHEET.md; part-27 README | demo output | matches demo | none |
| 30 | "What does JSON.parse(body) as Order check": "Nothing" | quiz 147 Q1 question | [MDN: JSON.parse](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse) (`JSON.parse` throws `SyntaxError` on invalid text) | tightened | "What does the `as Order` in JSON.parse(body) as Order check while the program runs?" |
| 31 | Quiz 2, 3, 4: correct options true, others false | quiz 147 | demo output; code | correct | none |

## 148 to 151

This record lists only the problems a second reviewer found, not every claim checked, so it has no row in the table in [the index](README.md). The table's Part 27 row covers chapters 144 to 147. The reviewer read the text and code, ran the demos and wrote throwaway probes. Line wording in the findings is the reviewer's.

All findings were addressed before these chapters reached frontendcasebook.com. Some replacements were worded differently in the final text.

**Fact check of chapters 148 to 151, most serious first.** Items 1 to 10 are wrong statements and should be fixed before publishing.

**1.** `docs/GLOSSARY.md`
- **Sentence:** "The compiler loops over it and allows far deeper recursion than when the call is wrapped in something else."
- **Why:** False. A call wrapped in an object or a plain tuple is deferred and goes much deeper than a tail call. Only eager wrappers, such as a spread or a template string, stop at 47.
- **Evidence:** on 7.1.2, `{ next: R<...> }` and `[R<...>]` compile at 5000; the tail form fails at 1000.
- **Replace with:** "The compiler loops over it and allows far deeper recursion than when the result is spread or joined into a new string."

**2.** `chapters/part-27/151-types-for-published-packages/README.md`, question 6 hint
- **Sentence:** "Only interfaces can be extended by declaring them again."
- **Why:** False. Namespaces and enums can be augmented too, and a class can be extended through an interface of the same name.
- **Evidence:** a probe augmenting all three compiled on 5.9.3 and 7.1.2.
- **Replace with:** "An interface can be reopened by declaring it again, and a type alias cannot."

**3.** Same file
- **Sentence:** "Once `exports` exists, the old top level `types` field is not used, so declarations in a separate folder need a `types` condition."
- **Why:** Only true for resolvers that read `exports`. TypeScript 5 with `module: "commonjs"` and no `moduleResolution` still reads `types`.
- **Evidence:** same package: TS 5 `node10` typed it; TS 5 and 7 `bundler` gave TS7016.
- **Replace with:** "Under `node16`, `nodenext` and `bundler`, once `exports` exists the old top level `types` field is not used, so declarations in a separate folder need a `types` condition. The older `node10` resolution still reads it."

**4.** Same file
- **Sentence:** "Under `node16` and `node18` that is error 1471."
- **Why:** 1471 appears only for `import x = require(...)`. An ordinary `import` in a CommonJS file, which is far more common, gives 1479.
- **Evidence:** "TS1479: The current file is a CommonJS module whose imports will produce..."
- **Replace with:** "Under `node16` and `node18` that is error 1479 for an `import` statement in a CommonJS file, and error 1471 for `import x = require(...)`, the form the demo uses."

**5.** `chapters/part-27/150-migrating-to-typescript-6-and-7/README.md`, question 8 hint
- **Sentence:** "Six warns, and accepts settings five rejects and seven requires."
- **Why:** 6.0 reports deprecated options as errors, not warnings. Nothing shows that 7 requires a setting that 5 rejects.
- **Evidence:** 6.0.3 prints "error TS5107: Option 'moduleResolution=node10' is deprecated". The 6.0 post says "deprecation error".
- **Replace with:** "TypeScript 6 lets you silence the old options for a while and already accepts their replacements."

**6.** Same file
- **Sentence:** "An import of a file that is not there, such as a stylesheet with no declaration, is now checked."
- **Why:** Imports of missing files were always checked. Only side effect imports changed, and the error also appears when the stylesheet does exist.
- **Evidence:** 5.9.3 already gives TS2307 for `import x from "./nope"`; 7.1.2 gives TS2882 with `theme.css` present.
- **Replace with:** "A side effect import such as `import \"./theme.css\"` is now an error when no declaration covers the file, even if the file exists."

**7.** Same file, Go further
- **Sentence:** "[Chapter 144](../144-inference-and-generics/) (inference): what the stricter defaults check"
- **Why:** Chapter 144 says the opposite about itself.
- **Evidence:** 144 README: "they say nothing about what `strict` itself catches."
- **Replace with:** "[Chapter 146](../146-variance-and-assignability/) (variance): what `strictFunctionTypes`, one part of `strict`, rejects"

**8.** `chapters/part-27/149-type-check-performance/README.md`
- **Sentence:** "The times change between machines and runs. The counts do not, so compare those when you try a change, and time the result once on the machine that matters."
- **Why:** Counts change with `--checkers`, which this chapter mentions. They also differ between compiler versions.
- **Evidence:** same 40 files: 29,758 types at 1 checker, 35,594 at 4, 42,637 at 8.
- **Replace with:** "The times change between machines and runs. The counts stay the same for the same files, compiler version and `--checkers` setting, so keep those fixed, compare counts, and time the result once on the machine that matters."

**9.** Same file
- **Sentence:** "A faster transpiler in the build does not type check at all, so it changes how quickly code runs and not how quickly mistakes are found."
- **Why:** A transpiler does not make code run faster.
- **Evidence:** the chapter's own hint says these tools "remove types without checking them at all."
- **Replace with:** "A faster transpiler in the build does not type check at all, so it changes how soon your code runs and not how soon a type mistake is found."

**10.** Same file
- **Sentence:** "The first is declarations you did not write: the DOM library and every `.d.ts` in `node_modules` are checked unless `skipLibCheck` is on."
- **Why:** Only declaration files that are part of the program are checked.
- **Evidence:** a broken, unimported `.d.ts` in `node_modules` compiled clean on 5.9.3 and 7.1.2.
- **Replace with:** "The first is declarations you did not write: the DOM library and every `.d.ts` your program pulls in from `node_modules` are checked unless `skipLibCheck` is on."

**11.** `chapters/part-27/150-migrating-to-typescript-6-and-7/README.md`
- **Sentence:** "TypeScript 7 refuses five of those settings, and that is the easy part, because it says so."
- **Why:** The list before it has only three removed settings, plus the missing `strict`.
- **Evidence:** the other two, `downlevelIteration` and `esModuleInterop: false`, appear only in the demo.
- **Replace the first sentence of that paragraph with:** "A library has not touched its `tsconfig.json` in years: `target: \"es5\"`, `moduleResolution: \"node\"`, `baseUrl`, `downlevelIteration`, `esModuleInterop: false` and no `strict`."

**12.** `chapters/part-27/151-types-for-published-packages/README.md`
- **Sentence:** "A written policy that says new union members may appear in minor releases is cheaper, if consumers are told to keep a `default` branch."
- **Why:** Keeping a `default` branch is not enough. The demo's broken switch has one, and it asserts `never`.
- **Evidence:** `default: { const rest: never = s; return rest; }`
- **Replace with:** "A written policy that says new union members may appear in minor releases is cheaper, if consumers are told to handle unknown values in a `default` branch and not to assert `never` there."

**13.** `chapters/part-27/148-conditional-and-mapped-types/README.md`
- **Sentence:** "Inside a generic function the compiler cannot narrow to the computed type, so the body casts once."
- **Why:** The narrowing limit is real for conditional return types, but `buildPath` returns `string` and its cast is not needed.
- **Evidence:** removing `as Values` compiles on 5.9.3 and 7.1.2, including with `noUncheckedIndexedAccess`.
- **Replace with:** "Inside a generic function the compiler cannot narrow to a conditional return type, so such a function usually needs a cast. Keep the cast next to a test."
- **Also:** remove the cast in `conditional-and-mapped-types.ts`, or say it is only there for readability.

**14.** `chapters/part-27/148-conditional-and-mapped-types/conditional-and-mapped-types.ts`, `Getters`
- **Claim:** "`name` becomes `getName`, with that property's own type."
- **Why:** This is a real hole in the code. `keyof T & string` drops `?`, so the type promises a getter that may not exist.
- **Evidence:** `getters<{ name?: string }>({}).getName()` type checks, then throws "getName is not a function".
- **Add to Model limits:** "`getters` assumes every key is present: a missing optional property still gets a getter in the type and none in the object."

**15.** `quiz/questions.ts`, third question for 150
- **Why:** The marked answer is only right with `outDir` set. Without it, "Files are written next to their sources" is correct.
- **Evidence:** 7.1.2 with no `outDir`: no error, `src/index.js` beside the source.
- **Replace the prompt with:** "A project with sources in src, an `outDir` and no `rootDir` moves to TypeScript 7. What changes in the output?"

**16.** `chapters/part-27/148-conditional-and-mapped-types/README.md`
- **Sentence:** "Here both say a name runs to the next slash."
- **Why:** That is true, but the two parsers still disagree on empty names. The type reads the colon in `https:` as a name and the run-time regex does not.
- **Evidence:** `buildPath("https://api.test/users/:id", { id: 1 })` fails: property `""` is missing.
- **Replace with:** "Here both say a name runs to the next slash. They still differ on an empty name, so pass a path and not a full URL: the type reads the colon in `https:` as a name."

**17.** `conditional-and-mapped-types.ts` in the same folder as item 14
- **Sentence:** "What follows the path in a call: nothing, or exactly the named values."
- **Why:** Extra keys are rejected only in an object written at the call.
- **Evidence:** `const extra = { userId, postId, tab }` passed to `buildPath` compiles.
- **Replace with:** "What follows the path in a call: nothing, or an object with the named values."

**18.** `chapters/part-27/151-types-for-published-packages/README.md`, Model limits
- **Sentence:** "It does not know which files exist, and it ignores `typesVersions` and wildcard patterns."
- **Why:** It does lint wildcard entries. It misses one shared file written under both branches.
- **Evidence:** `./*` produced a finding; `import` and `require` both using `a.d.ts` returned `[]`.
- **Replace with:** "It does not know which files exist or expand wildcard patterns, it ignores `typesVersions`, and it misses one declaration file repeated under both `import` and `require`."
- **Code bug:** `lintExports` also throws `TypeError` on a `null` target such as `"./internal/*": null`.

**19.** All four chapter READMEs, "reference solutions on the solutions branch"
- **Why:** All four links are dead now, and the branch has no folders for 148 to 151.
- **Evidence:** HTTP 404 for all four; the 147 link gives 200.
- **Action:** push the solutions to the `solutions` branch before publishing. No wording change.

**Doubts and smaller wording problems**

**20.** 150 README: "One clean setting for a CommonJS library, `moduleResolution: \"bundler\"` with `module: \"commonjs\"`, is accepted only from TypeScript 6."
- **Why:** TypeScript's guide advises against this for published libraries.
- **Evidence:** its words: "`\"moduleResolution\": \"bundler\"` is infectious".
- **Replace with:** "One setting for a CommonJS project, `moduleResolution: \"bundler\"` with `module: \"commonjs\"`, is accepted only from TypeScript 6. For a package you publish, the TypeScript guide recommends `module: \"node18\"`."

**21.** 151 README: "Newer modes allow `require` of ES modules and accept it, which is why the author never saw it."
- **Why:** The cause is unproven. The chapter earlier says the library never reads its own published layout.
- **Replace with:** "Newer modes allow `require` of ES modules and accept it."

**22.** `docs/CHEATSHEET.md` row 150 (`docs/CHEATSHEET.md`): "a stylesheet import, a global type and `strict` each become errors by default."
- **Why:** `strict` cannot become an error.
- **Replace with:** "by default `strict` is on, and an undeclared stylesheet import or an unlisted global type is an error."

**23.** 149 README red flag: "Raising recursion workarounds instead of bounding what the type has to compute"
- **Why:** The phrase does not make sense.
- **Replace with:** "Working around recursion limits instead of limiting what the type has to compute"

**24.** 149 README question 6 hint: "The editor checks on every edit, inside one large program."
- **Why:** A reader may think the whole program is rechecked on each edit. I did not test this.
- **Replace with:** "The editor keeps one large program loaded and rechecks the open file as you type."

**25.** Two quiz prompts leave out a needed fact.
- **148, two dots:** no path is given, so "removes `users`" cannot be worked out. Add "in `/users/:userId/posts/:postId`".
- **151, first question:** a `.d.ts` beside the JavaScript would be found. Add "and no declaration files beside them".

**26.** 151 README: "Adding a required option breaks callers." and "Adding a field to a result breaks hand-built test doubles."
- **Why:** Calls that pass no options still compile, and an optional field breaks no test double.
- **Replace with:** "Adding a required option breaks callers who pass options." and "Adding a required field to a result breaks hand-built test doubles."

**Count:** I checked about 230 claims (an approximate tally) and about 200 were fine; demo outputs match, chapter tests and repo checks pass, challenges fail as intended, the other source links load, and the 6.0 claims were tested with 6.0.3 installed in the scratchpad (nothing in the repo was changed).
