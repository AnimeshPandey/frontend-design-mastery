# 147 · Types at the Runtime Boundary

> Level: L5 · Part 27 · Builds on: 144, 145

## The problem

The order screen reads `JSON.parse(body) as Order` and renders a line such as "3 units, 30.00". One day the server sends a quantity as text. Nothing throws and nothing is logged: the screen says "012 units", because `0 + "1"` is `"01"` and `"01" + 2` is `"012"`. The type said `qty: number`, and the compiler believed it, because `as` is an instruction to believe. In the demo, all 6 bad payloads get past the assertion: 4 throw somewhere else later, and 2 render without any error.

## How it works

![Diagram: unknown input, then validator, then typed value](diagram.svg)

Types are erased before the program runs. `JSON.parse` returns `any`, which is assignable to every type but `never`, so `const n: number = JSON.parse(text)` compiles with no error at all. Data from a server, `localStorage`, `postMessage`, a URL or a form is unknown until something checks it at run time.

A schema is that check written as a value. `string` and `number` are each a `Schema<T>`, and `object` and `array` build one from other schemas. A schema's `parse` method either returns a value of type `T` or throws a `ParseError` naming the path, such as `$.items[0].qty`. `Infer<typeof Order>` then derives the type from the schema, so there is one definition: add a field to the schema and the type has it, and you cannot add it to the type and forget the check. Parsing happens once, at the edge, and everything behind it can trust the type.

The same demo shows what the schema does to a response the type never mentioned: an error body sent with status 200 is rejected at `$.id`, where the cast lets it travel into `summary` and fail on `items`.

## The code

- [`Schema`, `Infer`, `ParseError`](types-at-the-runtime-boundary.ts)
- [`string`, `number`, `array`, `object`](types-at-the-runtime-boundary.ts)
- [`Order`, `readWithCast`, `readWithSchema`, `summary`](types-at-the-runtime-boundary.ts)

## Run it

```bash
npx tsx chapters/part-27/147-types-at-the-runtime-boundary/demo.ts
npx vitest run 147-types
```

<!-- demo-output:start -->
```text
MODEL: one order endpoint, read two ways, then rendered
[1/3] What reaches the screen
payload                     as Order                        schema  
--------------------------  ------------------------------  --------
correct                     right: 3 units, 30.00           right   
qty sent as text            wrong output: 012 units, 30.00  rejected
total sent as text          throws later: TypeError         rejected
total is null               throws later: TypeError         rejected
items missing               throws later: TypeError         rejected
id sent as a number         right: 3 units, 30.00           rejected
error body with status 200  throws later: TypeError         rejected
[2/3] Where the schema stops each bad payload
  $.items[0].qty: expected finite number, got string
  $.total: expected finite number, got string
  $.total: expected finite number, got null
  $.items: expected array, got undefined
  $.id: expected string, got number
  $.id: expected string, got undefined
[3/3] What the compiler knows
  parsed: any
  checked: { id: string; total: number; items: { sku: string; qty: number; }[]; }
  assigning JSON.parse(...) to a number: 0 errors

RESULT: with `as Order`, all 6 bad payloads got in: 4 threw later and 2 rendered without any error.
        the schema rejected 6 of 6 at the boundary, naming the field.
```
<!-- demo-output:end -->

## Trade-offs

Validation costs bundle bytes, plus CPU time on every payload, and a schema is one more thing to change with the API. Put it at trust boundaries: network responses, stored data, messages from other windows or workers, and URL state. Between your own functions the compiler is enough. Decide what a failure does before you need it: rejecting the whole response is right for a payment and wrong for a list where one bad row could be skipped and reported. Be careful with strictness across versions: a client that rejects unknown fields breaks the day the server adds one, so this schema ignores them. Generating types from an OpenAPI or GraphQL schema keeps client and server definitions together, but generated types alone check nothing at run time.

**Model limits:** four schema types, no optional fields, unions, defaults or transforms, and it stops at the first error. Libraries add those and report every error, and many implement the Standard Schema interface so tools can accept any of them. The demo's payloads were picked to fail in different ways; the split between 4 loud and 2 silent failures is about these payloads and not a rate.

## How it's done in production

- [Zod](https://zod.dev/): schemas with inferred TypeScript types
- [Standard Schema](https://standardschema.dev/): a shared interface that validation libraries implement
- MDN, [`JSON.parse`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/parse): what it returns and when it throws
- TypeScript Handbook, [Type assertions](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#type-assertions): removed at compile time, with no run time check
- TypeScript 3.0 release notes, [the `unknown` type](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-0.html#new-unknown-top-type): the type that must be narrowed or asserted before use

## Interview angle

1. What does `const user = (await res.json()) as User` guarantee? *Hint:* Nothing about its shape: `json()` only proves the body was valid JSON, and the assertion is erased. *Follow-up:* Where will the failure show up if the field is missing?
2. `unknown` or `any` for parsed JSON? *Hint:* `unknown` forces a check before use; `any` turns checking off for everything it touches. *Follow-up:* How would you make `JSON.parse` return `unknown` across a codebase?
3. How do you keep a validator and a type from drifting apart? *Hint:* Derive one from the other, usually the type from the schema. *Follow-up:* What changes if the API team owns an OpenAPI document?
4. Where in a frontend do you validate? *Hint:* Once, where data enters: network, storage, messages, URL; not between internal functions. *Follow-up:* Which boundary do teams forget?
5. A response fails validation in production. What should the user see? *Hint:* Depends on what a wrong value would cost: fail the view for money, drop and report one bad row in a list. *Follow-up:* What do you log without leaking personal data?
6. Should a client reject unknown fields? *Hint:* Usually not, or every additive server change breaks older clients. *Follow-up:* When is strict rejection right, for example for input you will send back?
7. How does a discriminated union change validation? *Hint:* Read the tag first, then validate the matching shape, and handle an unknown tag on purpose. *Follow-up:* What happens when the server adds a variant before the client deploys?
8. Your validator is slow on a 5 MB response. Options? *Hint:* Validate the envelope and what you read, page or stream the data, compile the schema, or move parsing to a worker. *Follow-up:* What do you give up with each?

## Red flags

- `as SomeType` on parsed JSON, `localStorage` or a `postMessage` payload
- A hand-written type and a hand-written check for the same data, changed separately
- Trusting a 200 status to mean the body has the expected shape
- Catching a validation error and carrying on with a half-built object
- Saying a value is safe because the compiler accepted it

## Challenges

1. **`optional`**: a schema wrapper for a field that may be missing. A present value is still checked, and the inferred type includes `undefined`.
2. **`safeParse`**: return bad data as a value instead of throwing: success with `data`, or failure with the failing `path`. `data` cannot be read without checking which one you have, and an error that is not a `ParseError` still throws.

```bash
npx vitest run --config vitest.challenges.config.ts 147-types
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-27/147-types-at-the-runtime-boundary).

## Go further

- [Chapter 145](../145-narrowing-and-discriminated-unions/) (narrowing): type guards, the smallest validator
- [Chapter 47](../../part-13/47-api-styles-and-bff/) (API styles): where the contract with the server is defined
- [Chapter 53](../../part-14/53-client-resilience-patterns/) (client resilience): what to do when a dependency fails
