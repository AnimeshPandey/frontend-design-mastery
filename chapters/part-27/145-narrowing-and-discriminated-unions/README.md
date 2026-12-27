# 145 · Narrowing and Discriminated Unions

> Level: L4 · Part 27 · Builds on: 144

## The problem

A list screen keeps `loading`, `data` and `error` as three separate fields. A request succeeds, the next one fails, the user presses retry, and the screen holds all three at once: loading, old rows and an old error. Which one it shows now depends on the order of the checks in the view. The three fields can be written in 8 combinations and 4 of them contradict themselves. Nothing stops code from creating them, because the type says they are fine.

## How it works

![Diagram: one tag, then compiler narrows, then no impossible states](diagram.svg)

A discriminated union is a set of object types that share one field with a different literal value in each. Here the field is `status`. `success` has `data`, `error` has `error`, and `loading` has neither, so a loading state with an old error cannot be written as a literal, and no check on `status` lets code read both. After `if (state.status === "success")`, or inside `case "success":`, the compiler narrows `state` to that one member, and `state.data` is readable with no `?.` and no `!`. `reduce` returns a whole new state for each event, so nothing is carried over by accident. In the demo, ok, fail, retry ends as `{"status":"loading"}`, while `looseReduce` ends with all three fields set.

The second gain arrives when the model changes. `assertNever(state)` in the `default` branch only type-checks while every member has been handled, because nothing but `never` can be passed as `never`. Add `{ status: "refreshing" }` to the union and the compiler points at 2 places, `view` and `canRefresh`. Add a `refreshing` boolean to the loose type and it points at 0: `looseReduce` and `looseView` keep compiling and quietly ignore it.

Narrowing also works through values. Since TypeScript 5.5, `ids.filter((id) => id !== undefined)` is inferred as `number[]`, because the compiler reads the callback as a type predicate. `filter((id) => !!id)` stays `(number | undefined)[]`: when it returns false, `id` may be `undefined` or the number 0, so a false result proves nothing, and an inferred predicate has to hold both ways.

A predicate you write yourself is different. `isUserByShape` claims `value is { name: string }` and only checks for an object. The compiler accepts the claim, and `value.name.toUpperCase()` throws on `{ id: 7 }`. `isUser` checks the field it promises.

## The code

- [`Request`, `reduce`, `view`, `canRefresh`](narrowing-and-discriminated-unions.ts)
- [`assertNever`](narrowing-and-discriminated-unions.ts)
- [`looseReduce`, `looseView`](narrowing-and-discriminated-unions.ts)
- [`isUser`, `isUserByShape`](narrowing-and-discriminated-unions.ts)

## Run it

```bash
npx tsx chapters/part-27/145-narrowing-and-discriminated-unions/demo.ts
npx vitest run 145-narrowing
```

<!-- demo-output:start -->
```text
MODEL: one list request, as three fields and as a tagged union
[1/3] States that can be written down, and where a retry ends up
model         writable shapes  with contradictory fields
------------  ---------------  -------------------------
three fields  8                4                        
tagged union  4                0                        
  after ok, fail, retry: three fields = {"loading":true,"data":["a"],"error":"503"}
  after ok, fail, retry: tagged union = {"status":"loading"}
[2/3] Add a fifth state and ask the compiler what now needs work
edit                               places the compiler points at
---------------------------------  -----------------------------
a refreshing flag (three fields)   0                            
a refreshing state (tagged union)  2                            
a cancel event (tagged union)      2                            
[3/3] Narrowing the compiler does for you, and narrowing it takes on trust
filter        inferred type         
------------  ----------------------
byCheck       number[]              
byTruthiness  (number | undefined)[]
byBoolean     (number | undefined)[]
  isUserByShape({ id: 7 }): accepted, then threw
  isUser({ id: 7 }):        rejected

RESULT: three fields allow 8 shapes, 4 of them contradictory; the union allows 4 and 0.
        a new state: 2 compile errors with the union, 0 with a flag.
```
<!-- demo-output:end -->

## Trade-offs

A union costs more to write than three optional fields, and an update that only changes one thing has to build a whole member. It also forces a decision that flags let you postpone: can the screen show old rows while it refreshes? If it can, that is its own state with its own `data`, not two flags that happen to be true together. Where two things really are independent, such as a panel being open and a request being in flight, keep them as two fields, or the union grows by multiplication. `assertNever` throws at run time, which is right for your own events and wrong for data from a server that may add values before your client updates: there, handle the unknown case on purpose.

**Model limits:** the request model has no caching, cancellation or stale response handling (chapter 08 covers the race). The error counts are for this file, where a new state reaches its two switches over `Request` and a new event reaches its two reducers; a real codebase has more consumers, which raises the number for the union and leaves the flag at zero.

## How it's done in production

- TypeScript Handbook, [Narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html): `typeof`, `in`, predicates, discriminated unions and exhaustiveness checking with `never`
- TypeScript 5.5 release notes, [inferred type predicates](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-5.html): when a callback narrows and why a truthiness check may not
- React docs, [Choosing the state structure](https://react.dev/learn/choosing-the-state-structure): avoid contradictions in state, with a status value in place of two booleans
- XState docs, [State machines and statecharts](https://stately.ai/docs/state-machines-and-statecharts): the same idea when transitions matter as much as states (chapter 44)

## Interview angle

1. A component has `isLoading`, `isError` and `data`. What goes wrong, and what would you write? *Hint:* Eight combinations, several meaningless; a union tagged by `status` leaves only the real ones. *Follow-up:* How do you model "showing old data while refreshing"?
2. How does exhaustiveness checking work? *Hint:* After every member is handled, the value in `default` has type `never`, so passing it to a `never` parameter compiles only while the list is complete. *Follow-up:* What should the run time do when the value came from a newer server?
3. What makes a field a discriminant? *Hint:* Every member has it and at least one gives it a literal type (`null` and `undefined` count), so comparing it rules members in or out. *Follow-up:* What happens if two members share a literal?
4. Why did `filter(Boolean)` not narrow your array? *Hint:* `Boolean` is declared to return `boolean` and not a predicate, and predicates are only inferred from a function body; `x => !!x` narrows objects but not numbers, since 0 is falsy too. *Follow-up:* Write the predicate that keeps zeros.
5. When is a custom type guard dangerous? *Hint:* The compiler does not check its body against its claim, so a partial check makes the rest of the program trust a lie. *Follow-up:* How would you keep the guard and the type from drifting apart?
6. `if (state.data)` versus `if (state.status === "success")`: which do you want in review? *Hint:* The tag says what you mean and survives a `data` of `0`, `""` or `false`. *Follow-up:* When does destructuring lose the narrowing?
7. A reducer has a `default: return state`. What did that trade away? *Hint:* New events compile without being handled, so the omission shows up as a screen that does not change. *Follow-up:* How do you keep the fallback for unknown actions and still be checked on your own?
8. When would you reach for a state machine library instead? *Hint:* When illegal transitions matter, not only illegal states: the union says what can exist, a machine says what can follow what. *Follow-up:* What does the union already give you without one?

## Red flags

- Two or more booleans that are never meant to be true together
- `data!` or `error!` to quiet the compiler where a check on the tag would narrow
- A `default` branch that swallows cases the code was supposed to handle
- A type guard that checks less than its return type claims
- One giant union that multiplies independent pieces of state into dozens of members

## Challenges

1. **`reduceUpload`**: an upload as a union of `idle`, `uploading` with `progress`, `done` with `url` and `failed` with `reason`. Events that make no sense in the current state leave it unchanged, and `progress` is only readable while uploading.
2. **`isAccount`**: a type guard for `{ id: number; owner: { name: string } }` that rejects every payload missing part of that shape.

```bash
npx vitest run --config vitest.challenges.config.ts 145-narrowing
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-27/145-narrowing-and-discriminated-unions).

## Go further

- [Chapter 144](../144-inference-and-generics/) (inference and generics): the other way types follow from what you wrote
- [Chapter 44](../../part-13/44-state-machines-and-statecharts/) (state machines and statecharts): legal transitions, not only legal states
- [Chapter 46](../../part-13/46-query-cache-and-invalidation/) (query cache): where server request states usually live
