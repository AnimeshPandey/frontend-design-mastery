# Fact check of Part 28: JavaScript you are asked to build

This record lists only the problems a second reviewer found, not every claim checked, so it has no row in the table in [the index](README.md). The reviewer read the text and code, ran the demos and wrote throwaway probes. Line wording in the findings is the reviewer's.

About 190 claims checked in December 2026, including the 24 quiz answers, about 176 of them fine. All fourteen findings were applied before the part was released; finding 14 changed the heading and diagram only.

Problems are listed most serious first.

**1. Code bug: a `once` listener can run twice**
- File: `chapters/part-28/154-event-emitters/event-emitters.ts`, in `createEmitter.once`.
- Code: `off(name, listener); listener(value);`
- Why it is wrong: if an earlier listener emits the same event again, the inner emit runs the `once` wrapper. The outer emit still holds it in its copy and runs it again.
- Evidence: my probe got 2 calls from `createEmitter`, and 1 each from Node `EventEmitter` and `EventTarget`. The same stale wrapper can also delete a listener that was removed and then added again with `on` during the emit.
- Replacement:
```ts
once(name, listener) {
  let done = false;
  const run = (value: any) => {
    if (done) return;
    done = true;
    if (map(name).get(listener) === run) off(name, listener);
    listener(value);
  };
  return add(name, listener, run);
},
```

**2. Code bug: `deepClone` silently changes subclasses of built in types**
- Files: `156-deep-clone/deep-clone.ts` and `156-deep-clone/README.md` (under `chapters/part-28/`).
- Sentence: "an instance of a class may hold private state that no outside code can read, so returning a plain object would be a quiet lie."
- Why it is wrong: subclasses of `Date`, `RegExp`, `Map`, `Set` and `Array` never reach the prototype check. They come back as the base type with no error.
- Evidence: `class Tags extends Set` came back as `Set`. Subclasses of `Map`, `Array` and `Date` did the same, and a class field on the `Map` subclass was lost.
- Replacement: keep the sentence and fix the code. Before the `Date` branch, add:
```ts
const known = [Object.prototype, Array.prototype, Date.prototype, RegExp.prototype, Map.prototype, Set.prototype, null];
if (!known.includes(Object.getPrototypeOf(source))) throw new TypeError("cannot clone a class instance");
```

**3. `deepEqual` calls different values equal, and the limits do not say so**
- File: `chapters/part-28/157-deep-equality/README.md`.
- Sentence: "Cycles overflow the stack, and symbol keys, getters, typed arrays and errors are not handled."
- Why it is wrong: "not handled" hides silent `true` answers, well beyond the types listed.
- Evidence: `deepEqual` returned `true` for two instances with different private fields, `new Number(1)` and `new Number(2)`, two different errors, two different URLs, and two `ArrayBuffer`s with different bytes. `isDeepStrictEqual` said `false` for all of these except the private fields.
- Replacement: "Cycles overflow the stack, and symbol keys are ignored. A value that keeps its content outside its own keys, such as an error, a URL, an ArrayBuffer, a wrapped number or a class with private fields, can compare as equal when the content differs."

**4. The LRU eviction is not constant time in V8**
- File: `chapters/part-28/155-lru-cache-and-memoize/README.md`.
- Sentences: "A `Map` gives both, because it iterates in insertion order." and "No linked list is needed." Interview question 1 also asks for "constant time operations" with the hint "A `Map` remembers insertion order."
- Why it is wrong: `map.keys().next()` has to step over the gaps left by deleted keys, so eviction slows down as the cache grows.
- Evidence (Node 24): an evicting `set` in `createLru` took 139 ns at capacity 100, 8.8 µs at 10,000 and 53 µs at 100,000. On a raw `Map` of 100,000, deleting a known key took 81 ns, against 22 µs for deleting the first key from the iterator.
- Replacement for "No linked list is needed.": "That is enough for a small cache. In Chrome and Node, finding the first key gets slower as a large cache keeps deleting, so a cache with many thousands of entries should use a map with a doubly linked list."
- Replacement hint: "A map for lookup and a doubly linked list for order. A `Map` alone works for small caches."

**5. Wrong count of skipped listener cases**
- File: `chapters/part-28/154-event-emitters/README.md`.
- Sentence: "The demo shows the skipped listener in two of five cases."
- Why it is wrong: only "first listener removes itself" shows the skip. In "first removes the second", `b` does not run because it was removed on purpose, and the DOM does the same. In the throwing case, the error stops the loop.
- Replacement: "The demo shows the skipped listener in its first case."

**6. Arrays do keep their content in enumerable string keys**
- File: `chapters/part-28/156-deep-clone/README.md`.
- Sentence: "`Date`, `RegExp`, `Map`, `Set` and arrays each need their own constructor, because their content is not in enumerable string keys."
- Why it is wrong: array items are enumerable string keys, and `deepClone` copies them with `Object.keys`.
- Replacement: "`Date`, `RegExp`, `Map`, `Set` and arrays each need their own constructor. A plain object built from their keys would lose the type, and for the first four it would lose the content too."

**7. `any` changes more than the failure rule**
- File: `chapters/part-28/152-promise-combinators/README.md`.
- Sentence: "The other two built in combinators change only the failure rule."
- Why it is wrong: `any` also changes the success rule, because one success is enough. `allSettled` changes the shape of each result.
- Replacement: "The other two built in combinators use the same parts with different rules."

**8. Quiz 152, first question: the marked answer is too broad**
- File: `quiz/questions.ts`.
- Answer: "When a later input settles before an earlier one"
- Why it is wrong: with three inputs settling in the order second, first, third, the result is correct. The failure needs the last input to settle early.
- Replacement: "When the last input settles before an earlier one"

**9. Quiz 156, `__proto__` question: a second option can be defended**
- File: `quiz/questions.ts`.
- Question: "A key loop copies parsed JSON that has an own key named `__proto__`. What happens?"
- Why it is wrong: if the value is a number or string, the setter ignores it, so "The key is skipped" is right.
- Replacement: "A key loop copies parsed JSON that has an own key named `__proto__` holding an object. What happens?" Also change the option "The key is skipped" to "The key is renamed".

**10. Quiz 154, DOM duplicate question: a second option can be defended**
- File: `quiz/questions.ts`.
- Option: "Once for each target"
- Why it is wrong: the question never says the two additions are on the same target.
- Replacement question: "In the DOM, one function is added twice to the same element for the same event and phase. How often does it run for one event there?" Change that option to "It depends on the order".

**11. `stableKey` accepts some class instances**
- File: `chapters/part-28/155-lru-cache-and-memoize/README.md`.
- Sentence: "For a function, a `Map`, a `Date` or a class instance it throws"
- Evidence: an instance of `class L extends Array` gives the same key as a plain array. Extra properties on an array are also dropped.
- Replacement: add to Model limits: "An array is keyed by its items only, so an array subclass or an extra property on an array is not noticed."

**12. "Window" means a fixed slice here**
- File: `chapters/part-28/153-concurrency-limits-and-retries/README.md`.
- Sentence: "the busiest 100 ms window holds 100 retries without randomness and 12 with it."
- Why it is wrong: the demo counts fixed slices. With the same seed, the busiest sliding 100 ms window holds 16.
- Replacement: "when time is cut into slices of 100 ms, the busiest slice holds 100 retries without randomness and 12 with it."

**13. The `withAny` challenge has an unstated rule**
- File: `chapters/part-28/154-event-emitters/README.md`.
- Sentence: "wrap an emitter so that one handler hears every event and can stop listening."
- Why it is wrong: the test also requires that handler to run before the named listeners.
- Replacement: "wrap an emitter so that one handler hears every event, before the named listeners do, and can stop listening."

**14. Capitals in the chapter title**
- Files: `155-lru-cache-and-memoize/README.md` and `diagram.svg` (under `chapters/part-28/`).
- Text: "Lru Cache and Memoize", in the heading, the diagram text and its aria label.
- Replacement: "LRU Cache and Memoize"
