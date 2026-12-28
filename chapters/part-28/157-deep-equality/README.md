# 157 · Deep Equality

> Level: L5 · Part 28 · Builds on: 156

## The problem

A settings page shows "You have unsaved changes" when nothing changed, because the server sent the same object with its keys in another order and the check compared JSON text. The fix that replaces it loops over the keys of the first object, and now a new field added to the second goes unnoticed, so the Save button stays disabled. In the demo the text comparison gets 7 of 9 pairs wrong and the key loop 6.

## How it works

![Diagram: two values, then compare by type, then equal or not](diagram.svg)

Deep equality starts with a decision, not with code: which differences matter. `deepEqual` makes these. Primitives are compared with `Object.is`, so `NaN` equals `NaN` and `-0` differs from `0`. A missing key differs from a key holding `undefined`, and so does a hole in an array. Two objects need the same prototype, so a class instance is not a plain object with the same fields.

Then each type is compared by its own content. A `Date` is its time. A `RegExp` is its source and flags. A `Map` needs the same size and, for each key, an equal value. A `Set` needs the same members. For objects and arrays, the number of keys must match and each key of the first must be a key of the second. Checking the count is what the one sided loop forgets, and `propertyIsEnumerable` is what stops an inherited, hidden or missing key from standing in for a listed one.

Node ships a strict comparison, `isDeepStrictEqual`, and the tests use it as a reference over thousands of random pairs. In the browser there is no built in equivalent, which is why teams write one or add a library.

### The follow-up: say where they differ

A form that reports changes nobody made is easier to fix when the comparison names the field. [`firstDifference`](deep-equality.ts) returns a path such as `value.user.tags[1]`, or `null` when `deepEqual` would say the two match. It walks arrays and plain objects and compares other types whole. One common cause it finds is a key that is missing on one side and `undefined` on the other.

## The code

- [`jsonEqual` and `loopEqual`](deep-equality.ts): the two short answers
- [`deepEqual`](deep-equality.ts): prototype first, then content by type

## Run it

```bash
npx tsx chapters/part-28/157-deep-equality/demo.ts
npx vitest run 157-deep
```

<!-- demo-output:start -->
```text
MODEL: nine pairs, compared four ways
[1/1] Does it say equal?
pair                                 expected  JSON text  key loop  node:util  deepEqual
-----------------------------------  --------  ---------  --------  ---------  ---------
same keys, other order               equal     differ     equal     equal      equal    
second has an extra key              differ    differ     equal     differ     differ   
NaN and NaN                          equal     equal      differ    equal      equal    
NaN and null                         differ    equal      differ    differ     differ   
undefined key and no key             differ    equal      equal     differ     differ   
a Date and its text                  differ    equal      differ    differ     differ   
Maps with other content              differ    equal      equal     differ     differ   
a hole and undefined                 differ    equal      equal     differ     differ   
a class instance and a plain object  differ    equal      equal     differ     differ   

RESULT: wrong answers out of 9: JSON text 7, key loop 6, node:util 0, deepEqual 0.
        "equal" is a choice: the expected column is the one a form's unsaved changes check needs.
```
<!-- demo-output:end -->

## Trade-offs

A deep comparison walks everything when the values are equal, which is the common case for an unsaved changes check, so running it on each keystroke over a large form costs real time. Comparing by reference is instant and works when updates always create new objects along the changed path. Often the better design tracks which fields were edited instead of comparing at all.

**Model limits:** `Map` keys and `Set` members are matched by identity, so two sets of equal objects count as different, which is not what `isDeepStrictEqual` does. Cycles overflow the stack, and symbol keys are ignored. A value that keeps its content outside its own keys, such as an error, a URL, an `ArrayBuffer`, a wrapped number or a class with private fields, can compare as equal when the content differs.

## How it's done in production

- Node.js, [`util.isDeepStrictEqual`](https://nodejs.org/api/util.html#utilisdeepstrictequalval1-val2-options): the rules of the strict comparison
- MDN, [Equality comparisons and sameness](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Equality_comparisons_and_sameness): `===`, `Object.is` and same value zero
- React, [`memo`](https://react.dev/reference/react/memo): why React compares each prop with `Object.is` and warns against deep checks
- MDN, [`propertyIsEnumerable()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Object/propertyIsEnumerable): own keys that show up in a listing

## Interview angle

1. Write a deep equality function. *Hint:* Say which differences count before you code. *Follow-up:* Which of your choices would a test framework make differently?
2. Why not compare `JSON.stringify` output? *Hint:* Order matters to text and some values change. *Follow-up:* When is it acceptable?
3. How do `===` and `Object.is` differ? *Hint:* `NaN` and the two zeros. *Follow-up:* What does a `Set` use?
4. Your loop says two different objects are equal. Why? *Hint:* It only visited one side's keys. *Follow-up:* What two checks fix it?
5. How do you compare sets of objects? *Hint:* Membership is by identity, so you must search. *Follow-up:* What does that cost?
6. How do you handle cycles? *Hint:* Remember the pairs already being compared. *Follow-up:* Why is it safe to assume a repeated pair is equal?
7. Why does React not compare props deeply by default? *Hint:* The check can cost more than the render. *Follow-up:* What has to be true of updates instead?
8. A form reports changes that are not there. How do you debug it? *Hint:* Find the first path that differs. *Follow-up:* How would you report that path from your function?

## Red flags

- Comparing serialised text
- Looping over one object's keys only
- Treating a missing key and `undefined` as the same without saying so
- No thought about `NaN`
- A deep comparison inside a render on large data

## Challenges

1. **`equalCyclic`**: compare objects that refer to themselves without overflowing.
2. **`equalSets`**: match set members by content, using each member once.

```bash
npx vitest run --config vitest.challenges.config.ts 157-deep
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-28/157-deep-equality).

## Go further

- [Chapter 156](../156-deep-clone/) (deep clone): the same walk, producing a value
- [Chapter 43](../../part-13/43-reactivity-models/) (reactivity): systems that avoid comparing by tracking changes
