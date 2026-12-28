# 156 · Deep Clone

> Level: L5 · Part 28 · Builds on: 155

## The problem

A settings form copies the saved object so that Cancel can throw the edits away. The copy is `JSON.parse(JSON.stringify(saved))`. It works until the object holds a `Date`, which comes back as a string, or a `Set`, which comes back as `{}`, and nothing reports either. The hand written replacement, a loop over keys, has a worse fault: given parsed input with a `__proto__` key, it changes the prototype of the copy, so the data decides what properties the copy inherits.

## How it works

![Diagram: object graph, then copy each type once, then equal and separate](diagram.svg)

A deep clone has to answer three questions for each value: what type is it, have I copied it already, and can I copy it honestly.

Primitives are returned as they are. `Date`, `RegExp`, `Map`, `Set` and arrays each need their own constructor. A plain object built from their keys would lose the type, and for the first four it would lose the content too. A map from original to copy answers the second question. The copy is recorded before its children are walked, which lets a cycle end, and a second reference to the same object gets the same copy.

The third question is where `deepClone` throws. A function cannot be copied, and an instance of a class may hold private state that no outside code can read, so returning a plain object would be a quiet lie. Plain objects are copied with `Object.defineProperty`, which creates an ordinary key even when its name is `__proto__`.

The platform already has `structuredClone`, and it should be the first choice. It handles the types above, cycles and shared references. It throws on functions, and it returns a class instance as a plain object without its methods. In the demo it changes 1 of 9 values silently, against 7 for the JSON round trip.

### The follow-up: a very deep tree

Each level of a recursive clone uses a stack frame, so a long enough chain throws `RangeError`. The test builds one 100,000 links deep, which neither `deepClone` nor, in Node 24, `structuredClone` can copy. [`cloneDeepTree`](deep-clone.ts) keeps its own list of objects still to fill: it makes each empty copy when it first sees the source, and fills it on a later turn of the loop. It handles only plain objects and arrays, to keep the idea visible.

## The code

- [`jsonClone` and `loopClone`](deep-clone.ts): the two short answers
- [`deepClone`](deep-clone.ts): one branch per type and a map of copies

## Run it

```bash
npx tsx chapters/part-28/156-deep-clone/demo.ts
npx vitest run 156-deep
```

<!-- demo-output:start -->
```text
MODEL: nine values, copied four ways
[1/1] Kept as it was, silently changed, or refused
value                        key loop  JSON     structuredClone  deepClone
---------------------------  --------  -------  ---------------  ---------
a Date                       changed   changed  kept             kept     
an undefined property        kept      changed  kept             kept     
NaN                          kept      changed  kept             kept     
a Map                        changed   changed  kept             kept     
an object that holds itself  throws    throws   kept             kept     
one object in two places     changed   changed  kept             kept     
a key named "__proto__"      changed   kept     kept             kept     
a class instance             changed   changed  changed          throws   
a function                   kept      changed  throws           throws   

RESULT: values changed with no error: key loop 5, JSON 7, structuredClone 1, deepClone 0.
        structuredClone is the built in choice; it turns a class instance into a plain object.
```
<!-- demo-output:end -->

## Trade-offs

Every deep copy costs time and memory in proportion to the whole graph, including the parts nobody will change. State libraries avoid that by copying only the path to the value that changed and sharing the rest. A copy through JSON is still right when the data came from JSON and goes back to it. Throwing on unknown types makes failures visible and means the function needs a new branch for each type the app adds.

**Model limits:** `deepClone` copies enumerable string keys only, so symbol keys, getters and property flags are not preserved. Extra properties set on a `Date`, `Map` or `Set` are not copied. It does not handle typed arrays, `Error`, `Blob` or other platform objects, and it recurses, so a very deep structure can overflow the stack.

## How it's done in production

- HTML Standard, [structured serialization](https://html.spec.whatwg.org/multipage/structured-data.html#safe-passing-of-structured-data): what `structuredClone` and `postMessage` can copy
- MDN, [`structuredClone()`](https://developer.mozilla.org/en-US/docs/Web/API/Window/structuredClone): transfer and the errors it throws
- MDN, [`JSON.stringify()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/stringify): what the text form cannot hold
- MDN, [prototype pollution](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/Prototype_pollution): how copied keys become inherited properties

## Interview angle

1. What is wrong with cloning through JSON? *Hint:* Types change and values vanish without an error. *Follow-up:* When is it still fine?
2. How do you handle a cycle? *Hint:* Record the copy before you walk its children. *Follow-up:* What else does that map give you?
3. Why does a `Map` need its own branch? *Hint:* Its entries are not properties. *Follow-up:* Should map keys be cloned too?
4. What does `structuredClone` not do? *Hint:* Think of functions, prototypes and getters. *Follow-up:* What happens to a class instance?
5. A key is named `__proto__`. Why does it matter? *Hint:* Assignment runs a setter on the prototype. *Follow-up:* Which other operations are exposed?
6. When would you not deep clone at all? *Hint:* When only one path changes. *Follow-up:* How does structural sharing work?
7. How would you test a clone function? *Hint:* Equal to the source and sharing no object with it. *Follow-up:* How do you generate inputs?
8. What breaks on a very deep tree? *Hint:* The call stack has a fixed limit. *Follow-up:* How would you rewrite it?

## Red flags

- A JSON round trip on data that holds dates or maps
- `for...in` with plain assignment over untrusted keys
- No memory of copied objects, so cycles never end
- Returning a plain object where a class instance was expected
- Writing a clone by hand without saying that `structuredClone` exists

## Challenges

1. **`cloneInstances`**: keep the prototype, getters and symbol keys of what you copy.
2. **`cloneViews`**: copy typed arrays so that two views of one buffer still share one buffer.

```bash
npx vitest run --config vitest.challenges.config.ts 156-deep
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-28/156-deep-clone).

## Go further

- [Chapter 157](../157-deep-equality/) (deep equality): how to check that a copy is the same
- [Chapter 155](../155-lru-cache-and-memoize/) (caches): why a cache may need to hand out copies
