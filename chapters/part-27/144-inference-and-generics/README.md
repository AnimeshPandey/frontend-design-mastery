# 144 · Inference and Generics

> Level: L4 · Part 27 · Builds on: 68

## The problem

A settings screen calls `emit("save", { id: 1 })` on the app's event bus. The handler listens for `saved`, so nothing happens: no error in the editor, none in CI, none in the console. The same codebase has a `pluck` helper that accepts any string as a column name, and a sort control whose fallback can be a value that is not one of its options. Each helper is typed too loosely, with `string`, `any`, or a generic that lets a wrong value join the type, so the wrong call type-checks. This chapter types five such helpers twice and asks the compiler to judge the same calls. The loose signatures reject 0 of 8 wrong ones. The generic signatures reject all 8, and the caller writes no extra annotation except the event map.

## How it works

![Diagram: call site, then inference, then checked result](diagram.svg)

A generic function has type parameters that the compiler fills in from each call. In `pluck<T, K extends keyof T>(rows, key)`, `T` comes from the rows and `K` from the key, and `K extends keyof T` says the key must be one of the row's properties. The return type `T[K][]` then follows from those two, so `pluck(rows, "name")` is `string[]` without anyone writing it. `loosePluck` takes `string` and returns `any[]`, which is assignable to `number[]` just as happily.

`createEmitter<Events>` takes the one thing the compiler cannot infer, the map from event names to payloads. After that, `emit("save", …)` fails because `save` is not a key, `emit("saved", { id: "1" })` fails on the payload, and the handler parameter in `on("saved", (p) => …)` is typed from the map, so `p.uuid` is an error. Inside, it reuses the untyped emitter: the types are a contract at the edge, and the storage behind it can stay simple.

Inference picks one type from every place a parameter appears, and that can work against you. `looseSelect(["asc", "desc"], "dsc")` compiles, because the typo is one more candidate and `V` becomes `"asc" | "desc" | "dsc"`. `createSelect` marks the fallback `NoInfer<V>` (TypeScript 5.4), so only `options` decide `V` and the typo is rejected. Literal types have a similar problem: when a type parameter takes a whole array, as in `<P extends readonly string[]>(paths: P)`, it is normally inferred as `string[]`. `createRoutes` uses a `const` type parameter (5.0), which keeps `readonly ["/", "/settings"]`, so `to("/setings")` is an error.

The last pair is not a function. Annotating the theme as `Record<string, string>` checks the values and then forgets the keys, so `annotatedTheme.primry` compiles. `satisfies` (4.9) runs the same check and keeps the inferred type, so `theme.primry` is an error.

## The code

- [`pluck` and `loosePluck`](inference-and-generics.ts)
- [`createEmitter` and `createLooseEmitter`](inference-and-generics.ts)
- [`createSelect`, `createRoutes`, `theme`](inference-and-generics.ts)
- [`score` and `typecheck`](../../../lib/typecheck.ts): run the TypeScript 7 compiler over a file and count which lines it rejects

## Run it

```bash
npx tsx chapters/part-27/144-inference-and-generics/demo.ts
npx vitest run 144-inference-and-generics
```

<!-- demo-output:start -->
```text
MODEL: one set of calls, checked against loose and generic signatures
[1/3] Wrong calls the compiler rejects
helper        wrong calls  loose rejects  generic rejects
------------  -----------  -------------  ---------------
pluck         2            0              2              
event bus     3            0              3              
sort select   1            0              1              
route table   1            0              1              
theme tokens  1            0              1              
  Correct calls rejected by either version: 0.
[2/3] What the compiler inferred, from its own declaration output
binding  inferred type                       
-------  ------------------------------------
names    string[]                            
routes   readonly ["/", "/settings"]         
typo     readonly ("asc" | "desc" | "dsc")[] 
tokens   { primary: string; danger: string; }
flat     Record<string, string>              
[3/3] What the numbers mean
  A generic signature moves the check to the call site: apart from the event map, the caller writes no types and still gets errors.

RESULT: loose signatures rejected 0 of 8 wrong calls; generic signatures rejected 8 of 8.
        correct calls rejected: 0.
```
<!-- demo-output:end -->

## Trade-offs

Generics pay off at a boundary many people call: a shared helper, a store, an event bus, a design system prop. In a function with one caller they are ceremony, and a plain concrete type is easier to read and gives shorter errors. Each type parameter should appear at least twice, usually once in an argument and once in another argument or the result. A parameter used once relates nothing to anything and is often an `any` with better manners. `NoInfer`, `const` parameters and `satisfies` each remove one surprise, at the price of one more thing a reader has to know. Long chains of conditional types can give callers errors nobody can act on, so test the error a wrong call produces, not only that it produces one.

The types are erased before the code runs. `createEmitter` will deliver any payload that reaches it from JSON, a `postMessage` or an `any`, so data from outside the program still needs a runtime check.

**Model limits:** eight wrong calls across five helpers were chosen to show one mistake each, so the 0 against 8 is a demonstration and not a measurement of any codebase. The compiler runs with `strict` on, the default since TypeScript 6.0. These eight verdicts are the same with it off, so they say nothing about what `strict` itself catches. Passing the checker says nothing about the values at run time.

## How it's done in production

- TypeScript Handbook, [Generics](https://www.typescriptlang.org/docs/handbook/2/generics.html): type argument inference, constraints and `keyof`
- TypeScript Handbook, [Type inference](https://www.typescriptlang.org/docs/handbook/type-inference.html): best common type and contextual typing
- TypeScript 5.4 release notes, [the `NoInfer` utility type](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-4.html)
- TypeScript 5.0 release notes, [`const` type parameters](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-0.html)
- TypeScript 4.9 release notes, [the `satisfies` operator](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html)
- TypeScript blog, [Announcing TypeScript 7.1](https://devblogs.microsoft.com/typescript/announcing-typescript-7-1/): the compiler API that `lib/typecheck.ts` uses

## Interview angle

1. You are handed `function get(obj: any, key: string): any`. How would you type it? *Hint:* `<T, K extends keyof T>(obj: T, key: K): T[K]`, so a wrong key fails and the result has the property's type. *Follow-up:* What changes if the key is a dotted path such as `"user.address.city"`?
2. Why does `looseSelect(["asc", "desc"], "dsc")` compile? *Hint:* Both arguments are inference sites for `V`, so the typo widens the union; `NoInfer<V>` takes the second site out. *Follow-up:* How did people solve this before 5.4?
3. When is an explicit type argument the right call? *Hint:* When nothing at the call site carries the information, as with the event map or `new Set<string>()`. *Follow-up:* What happens to the other parameters once you pass one explicitly?
4. What is the difference between annotating a constant and using `satisfies`? *Hint:* An annotation makes the declared type the variable's type; `satisfies` checks against it and keeps the inferred one. *Follow-up:* Which would you use for a config object that other modules index by literal key?
5. A type parameter bound to a whole array argument infers `string[]` and you need the literals. What are your options? *Hint:* A `const` type parameter, or `as const` at the call site, which puts the burden on every caller. *Follow-up:* Why can a `const` parameter still infer a mutable array type if the constraint is mutable?
6. How would you test a type? *Hint:* Compile probes and assert which lines fail, or use `@ts-expect-error` on calls that must not compile. *Follow-up:* What can go wrong with `@ts-expect-error` when the error is not the one you meant?
7. A teammate's generic helper produces a 40-line error on a wrong call. What do you change? *Hint:* Flatten the constraint so the failing property is named at the argument, split overloads, or drop generality nobody uses. *Follow-up:* When would you accept a worse error to get better inference?
8. Your typed event bus receives messages from a worker. Is it type safe? *Hint:* No: the types describe what your code sends, and the worker's data is unchecked until you validate it. *Follow-up:* Where does the validation go so the rest of the app can trust the event map?

## Red flags

- A type parameter that appears once in the signature
- `any` in the signature of a shared helper, which silently switches off checking for every caller
- Passing explicit type arguments to silence an inference error instead of fixing the signature
- Annotating a lookup table as `Record<string, …>` and losing typo checks on its keys
- Treating compile-time types as validation for data that arrives at run time

## Challenges

1. **`groupBy`**: type and implement `groupBy(rows, keyOf)`. The key function's parameter is inferred from the rows, and the result is typed by the keys that function returns, so asking for a group that cannot exist is an error.
2. **`createStore`**: a store with `get(key)` and `set(key, value)` where an unknown key or a value of the wrong type does not compile.

```bash
npx vitest run --config vitest.challenges.config.ts 144-inference-and-generics
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-27/144-inference-and-generics).

## Go further

- [Chapter 68](../../part-16/68-component-api-design/) (component API design): where these signatures meet a design system
- [Chapter 43](../../part-13/43-reactivity-models/) (reactivity models): a typed `signal<T>` is the same pattern
- TypeScript Handbook, [Creating types from types](https://www.typescriptlang.org/docs/handbook/2/types-from-types.html): `keyof`, indexed access, conditional and mapped types
