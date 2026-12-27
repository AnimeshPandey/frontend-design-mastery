# 146 · Variance and Assignability

> Level: L5 · Part 27 · Builds on: 144

## The problem

`addAnimal(animals, tom)` takes an `Animal[]`. A developer passes it the `dogs` array, which is allowed, and it pushes a plain animal into the list of dogs. The next `dogs.map((d) => d.bark())` throws `TypeError: d.bark is not a function`, in a file that type-checked under `strict`. The same hole exists for a callback written with method syntax. Of 7 buggy assignments in the demo, the compiler accepts 3. Knowing which 3 tells you where review and runtime checks still have work to do.

## How it works

![Diagram: assignment, then variance rule, then accepted or not](diagram.svg)

A `Dog` can be used wherever an `Animal` is expected, because it has everything an `Animal` has. Variance says what that means for a type built from them. A producer of dogs is a producer of animals: what you read out is good enough. That is covariance. A consumer is the other way round: a function that handles any animal can stand in for a function that handles dogs, and one that only handles dogs cannot stand in for one that must take any animal. That is contravariance. Something that both reads and writes, such as a mutable array, is only safe when the types match exactly, which is invariance.

TypeScript checks arrays as covariant, so `Dog[]` is accepted as `Animal[]` even though the callee can write into it. A `readonly Animal[]` parameter accepts the same arrays and removes the write, which makes the covariance true. For callbacks, `strictFunctionTypes` (part of `strict`) checks parameters contravariantly when the member is a function property, `handle: (dog: Dog) => void`. It does not apply to method syntax, `handle(dog: Dog): void`, which stays bivariant: the narrower handler is accepted. Turn the flag off and the property form accepts it too. The exemption is deliberate, because many class hierarchies, including parts of the DOM types, would otherwise fail.

`interface Producer<out T>` and `Consumer<in T>` write the direction down (TypeScript 4.7). The compiler measures variance itself, so write an annotation only to state what is already true. The compiler rejects one that is too lenient, but accepts one stricter than needed, which then rejects assignments that would otherwise pass.

The last pair is about object literals. `withOptions({ retrys: 0 })` is rejected by the excess property check, which only looks at fresh literals. Put it in a variable that also has `timeoutMs` and it passes: a variable may carry extra properties, and `retries` silently takes its default. Had the variable had properties and none in common with the all-optional `Options`, weak type detection would have rejected it.

## The code

- [`addAnimal`, `names`](variance-and-assignability.ts)
- [`MethodSink`, `PropertySink`](variance-and-assignability.ts)
- [`Producer`, `Consumer`](variance-and-assignability.ts)
- [`withOptions`](variance-and-assignability.ts)

## Run it

```bash
npx tsx chapters/part-27/146-variance-and-assignability/demo.ts
npx vitest run 146-variance
```

<!-- demo-output:start -->
```text
MODEL: which assignments the compiler allows
[1/3] Every probe under strict mode
assignment                                                a bug  compiler
--------------------------------------------------------  -----  --------
Dog[] passed as Animal[], then written to                 yes    accepts 
Dog[] passed as readonly Animal[]                         no     accepts 
Dog handler where an Animal handler is needed (method)    yes    accepts 
Dog handler where an Animal handler is needed (property)  yes    rejects 
Animal handler where a Dog handler is needed (method)     no     accepts 
Animal handler where a Dog handler is needed (property)   no     accepts 
Producer<Dog> used as Producer<Animal>                    no     accepts 
Producer<Animal> used as Producer<Dog>                    yes    rejects 
Consumer<Dog> used as Consumer<Animal>                    yes    rejects 
misspelt option in a literal                              yes    rejects 
misspelt option through a variable                        yes    accepts 
  Buggy assignments accepted: 3 of 7.
[2/3] The same property probe with strictFunctionTypes off
  Dog handler as a function property: accepts.
[3/3] One accepted assignment, run
  dogs.length = 2; dogs.map((d) => d.bark()) -> TypeError: d.bark is not a function

RESULT: 3 of 7 buggy assignments compile under strict mode.
        written as a function property, the handler is checked; written as a method, it is not.
```
<!-- demo-output:end -->

## Trade-offs

Sound rules would be stricter and would reject a great deal of ordinary code, such as passing a `Dog[]` to a function that only reads it. The practical rules for a shared API: take `readonly` arrays and `Readonly` objects for input you do not mutate, write callback members as function properties so they are checked, and keep method syntax for class methods where you want the leniency. Annotate options at the point of creation (`const o: Options = …` or `satisfies Options`) so the excess property check sees them. The cost is that `readonly` spreads: a function that takes a mutable array cannot be handed a readonly one, so adopting it means working from the leaves of the codebase upwards.

**Model limits:** the demo covers arrays, callbacks, two annotated interfaces and object literals. It does not show the other known gaps, such as `any`, type assertions, non-null assertions, or an index access that returns `T` when the element is missing. Verdicts are for TypeScript 7.1.2, which the demo runs.

## How it's done in production

- TypeScript Handbook, [Type compatibility](https://www.typescriptlang.org/docs/handbook/type-compatibility.html): structural typing, and where the type system is unsound on purpose
- TSConfig reference, [`strictFunctionTypes`](https://www.typescriptlang.org/tsconfig/strictFunctionTypes.html): function syntax is checked and method syntax is not
- TypeScript 4.7 release notes, [variance annotations](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-7.html)
- typescript-eslint, [`method-signature-style`](https://typescript-eslint.io/rules/method-signature-style/): a lint rule that enforces the property form

## Interview angle

1. Why does `const animals: Animal[] = dogs` compile, and why is it a problem? *Hint:* Arrays are treated as covariant although they can be written; a push through `animals` puts a non-dog into `dogs`. *Follow-up:* What parameter type would make a read-only function safe to call?
2. Explain covariance and contravariance without the words. *Hint:* What you take out of a box may be more specific than promised; what you accept into a function must be at least as general as promised. *Follow-up:* Where does a type that does both end up?
3. Two interfaces differ only in `handle(d: Dog): void` against `handle: (d: Dog) => void`. Does it matter? *Hint:* Under `strictFunctionTypes` the property is checked contravariantly and the method stays bivariant. *Follow-up:* Why was the method form left lenient?
4. `withOptions({ retrys: 1 })` errors, but a variable holding `{ retrys: 1, timeoutMs: 5 }` passes. Why? *Hint:* Excess property checking applies to fresh literals; a variable is checked structurally, and extra properties are allowed. *Follow-up:* How would you catch the typo where the variable is declared?
5. What do `in` and `out` annotations do? *Hint:* They state the variance and the compiler checks it, which documents intent and saves work on deep or recursive types. *Follow-up:* What happens if the annotation is wrong?
6. Is the TypeScript type system sound? *Hint:* No, on purpose: array covariance, method bivariance, `any` and assertions trade safety for usability. *Follow-up:* Which of those would you lint against in a new codebase?
7. A `Promise<Dog>` where a `Promise<Animal>` is expected: safe? *Hint:* Yes, a promise only produces its value. *Follow-up:* What about a `Map<string, Dog>` passed as `Map<string, Animal>`?
8. A design system's `onChange` prop accepts a handler typed for a narrower value and crashes in production. How did it compile? *Hint:* The prop was probably declared with method syntax, or the handler went through `any`. *Follow-up:* How would you fix the component without breaking every caller at once?

## Red flags

- Writing to an array or object parameter typed as a supertype
- Method syntax for callback members in a shared library's types
- `as` used to force an assignment the compiler refused, with no runtime check
- Calling TypeScript sound, or treating a green type check as proof about runtime values
- Options objects built in a variable with no annotation and no `satisfies`

## Challenges

1. **`createChannel`**: a publish and subscribe channel for events of type `E` where a subscriber that needs a narrower event does not compile, and one that accepts a wider event does. `subscribe` returns a function that unsubscribes.
2. **`sortedByName`**: return a sorted copy of any list of animals. It must accept readonly arrays, keep the element type (dogs in, dogs out) and never change its input.

```bash
npx vitest run --config vitest.challenges.config.ts 146-variance
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-27/146-variance-and-assignability).

## Go further

- [Chapter 144](../144-inference-and-generics/) (inference and generics): where type parameters come from
- [Chapter 68](../../part-16/68-component-api-design/) (component API design): callback props are consumers
- TypeScript FAQ, [type system behaviour](https://github.com/microsoft/TypeScript/wiki/FAQ#type-system-behavior): the team's answers on bivariance and structural typing
