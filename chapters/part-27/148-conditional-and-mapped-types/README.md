# 148 · Conditional and Mapped Types

> Level: L5 · Part 27 · Builds on: 144, 145

## The problem

A service builds its URLs with `buildPath("/users/:userId/posts/:postId", params)`. A caller writes `userid` instead of `userId`. The compiler accepts it, because `params` is typed as any bag of strings and numbers, and the request goes to `/users/undefined/posts/3`. The route string already says which values are needed. In the demo, five wrong calls pass a loose type, and a type computed from the path's own text rejects all five.

## How it works

![Diagram: route string, then conditional type, then params type](diagram.svg)

A conditional type reads `A extends B ? C : D`. With `infer`, the pattern on the right can name a piece of what it matched, and with a template literal pattern that piece can be part of a string. `ParamNames` looks for a colon, takes what follows up to the next slash as a name, and calls itself on the rest. The result is a union such as `"userId" | "postId"`.

When the type being tested is a bare type parameter and you pass it a union, the conditional runs once for each member and joins the results. That is called distribution. It is why `ToArray<string | number>` is `string[] | number[]` and not an array that can hold both. Wrapping both sides in brackets tests the union as one type. It also explains `never`: it is the union with no members, so a distributed conditional over it runs zero times and gives `never`. `IsNever` needs the brackets to answer at all.

A mapped type walks over keys and builds an object type. `as` renames or drops a key on the way, and `Capitalize` with a template literal turns `name` into `getName`. When the mapped type walks `keyof T` directly, it keeps each property's `readonly` and `?`; `-readonly` and `-?` remove them.

The last step is the argument list. `PathArgs` is a tuple type: empty when the path has no names, one object when it has some. A rest parameter of that type makes the second argument appear only when it is needed. A path typed as plain `string` has no text to read, so `PathArgs` falls back to an optional bag of values and checks nothing.

## The code

- [`ParamNames`, `PathArgs`, `buildPath`](conditional-and-mapped-types.ts)
- [`ToArray`, `ToArrayOfAll`, `IsNever`, `IsNeverNaive`](conditional-and-mapped-types.ts)
- [`Getters`, `getters`](conditional-and-mapped-types.ts)

## Run it

```bash
npx tsx chapters/part-27/148-conditional-and-mapped-types/demo.ts
npx vitest run 148-conditional
```

<!-- demo-output:start -->
```text
MODEL: one URL builder, typed two ways
[1/3] Six calls: what the loose builder sends, and which compiler rejects it
call                    URL sent by the loose one         loose type  path type
----------------------  --------------------------------  ----------  ---------
correct                 /users/7/posts/3                  accepted    accepted 
name misspelt           /users/undefined/posts/3          accepted    rejected 
value missing           /users/7/posts/undefined          accepted    rejected 
extra value             /users/7/posts/3                  accepted    rejected 
nothing passed          /users/undefined/posts/undefined  accepted    rejected 
value for a fixed path  /health                           accepted    rejected 
[2/3] What the compiler works out from the text
  ParamNames<"/users/:userId/posts/:postId"> = "postId" | "userId"
  ParamNames<"/health"> = never
  keyof Getters<{ name; age }> = "getAge" | "getName"
  IsNever<never> = true
  IsNeverNaive<never> = never
[3/3] Where the check stops
case                       call                   verdict 
-------------------------  ---------------------  --------
path typed as string       any values             accepted
path is one of two routes  names for one of them  rejected
dot after a name           uses "name"            rejected
value is two dots          userId: ".."           accepted
  encoded by hand: /users/../posts/1  ->  fetched: /posts/1
  buildPath at run time: RangeError: userId cannot be ".."

RESULT: the loose type rejected 0 of 5 wrong calls; the path type rejected 5 of 5.
        a path known only at run time is not checked at all.
```
<!-- demo-output:end -->

## Trade-offs

A computed type costs something each time someone reads it. Error messages show the computed shape (`Record<"x" | "y", ...>`) and not your intent, and a type nobody on the team can change is a liability. Use one where a string or a key list is already the source of truth and mistakes are likely: routes, event names, translation keys, query builders.

The type is a second parser, and it must agree with the run-time one. Here both say a name runs to the next slash. They still differ on an empty name, so pass a path and not a full URL: the type reads the colon in `https:` as a name. A regular expression that stopped at a dot, beside a type that did not, would accept calls that fail. The type also cannot see values. `encodeURIComponent` leaves dots alone, and the URL parser treats `.` and `..` as directions, so `..` as a user id would drop `users` from the path. `buildPath` rejects both at run time.

Inside a generic function the compiler cannot narrow to a conditional return type, so such a function usually needs a cast. Keep the cast next to a test. Keep the cast next to a test.

**Model limits:** `getters` assumes every key is present: a missing optional property still gets a getter in the type and none in the object. no optional segments, wildcards, patterns or query string, and one name per segment. The measurements are of TypeScript 7.1.2 on small files.

## How it's done in production

- DefinitelyTyped, [`express-serve-static-core`](https://github.com/DefinitelyTyped/DefinitelyTyped/blob/master/types/express-serve-static-core/index.d.ts): `RouteParameters` reads Express route strings with template literal types to type `req.params`
- TypeScript Handbook, [Conditional types](https://www.typescriptlang.org/docs/handbook/2/conditional-types.html): `infer`, distribution and how to turn it off
- TypeScript Handbook, [Mapped types](https://www.typescriptlang.org/docs/handbook/2/mapped-types.html): modifiers and key remapping with `as`
- TypeScript 4.1 release notes, [template literal types](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-1.html): string patterns, key remapping and recursive conditional types
- MDN, [`encodeURIComponent`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/encodeURIComponent): the characters it leaves unescaped, including the dot
- URL Standard, [dot segments](https://url.spec.whatwg.org/#double-dot-path-segment): what the parser does with `.` and `..`

## Interview angle

1. When does a conditional type distribute over a union? *Hint:* Only when the checked type is a bare type parameter. *Follow-up:* How do you stop it, and when would you want to?
2. Why does `IsNever<T>` need square brackets to work? *Hint:* `never` is the union with no members at all. *Follow-up:* How would you detect `any` instead?
3. What does `infer` do inside a conditional type? *Hint:* It declares a type variable that the match fills in. *Follow-up:* What does `ReturnType` give for an overloaded function?
4. How do you turn keys like `name` into `getName`? *Hint:* Remap the key with `as`, `Capitalize` and a template literal. *Follow-up:* How would you drop some keys in the same pass?
5. A route helper typed from strings accepts any arguments. Why? *Hint:* The path has widened to `string` somewhere before the call. *Follow-up:* How do you keep route strings literal across modules?
6. What does a mapped type over `keyof T` keep that `Record` does not? *Hint:* The `readonly` and optional modifiers of each property. *Follow-up:* Write `Mutable<T>` and `Required<T>`.
7. Your function's return type is conditional on its input. What is awkward about writing the body? *Hint:* The compiler cannot narrow the type parameter, so you assert. *Follow-up:* When would overloads be the better choice?
8. Types pass, and a URL still hits the wrong endpoint. How? *Hint:* Types check names, never the values put into them. *Follow-up:* Which values change a path even after encoding?

## Red flags

- A type-level parser that disagrees with the run-time parser beside it
- `encodeURIComponent` treated as enough to keep a value inside its path segment
- Assuming a path or key typed as `string` is being checked
- `as` on a return value to silence a computed type, with no test
- Recursive types over user input or a very large route table, with no thought for depth

## Challenges

1. **`createDispatcher`**: from an event map such as `{ save: { id: number } }`, accept handlers named `onSave`, and return a function that takes an event name and exactly that event's payload.
2. **`getPath`**: read `"user.address.city"` from an object. A path that does not exist must not compile, and the result must have the type found there.

```bash
npx vitest run --config vitest.challenges.config.ts 148-conditional
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-27/148-conditional-and-mapped-types).

## Go further

- [Chapter 144](../144-inference-and-generics/) (inference): how a literal type survives a generic call
- [Chapter 147](../147-types-at-the-runtime-boundary/) (boundaries): checking the values that types cannot
- [Chapter 149](../149-type-check-performance/) (type-check speed): what recursive and multiplied types cost
