# 155 · LRU Cache and Memoize

> Level: L5 · Part 28 · Builds on: 02

## The problem

A memoised helper formats a `Map` of prices. The second call, with a different map, returns the first answer. The key was `JSON.stringify(args)`, and every `Map` turns into `{}`. The same key treats `undefined`, `NaN` and `null` as one argument. The cache has a second fault: it has no limit, so each new search term stays in memory for as long as the page is open, or it has a limit that throws away the page the user visits most, because it drops the oldest insert and not the least recently used one.

## How it works

![Diagram: arguments, then key and recency, then cached answer](diagram.svg)

A least recently used cache needs two operations to be cheap: find a key, and find the entry used longest ago. A `Map` gives both, because it iterates in insertion order. Deleting a key and setting it again moves it to the end, so `get` does that on every hit, and the first key of the iterator is always the one to drop. That is enough for a small cache. In Chrome and Node, finding the first key gets slower as a large cache keeps deleting: in one run on Node 24, an evicting write took about 130 ns at a capacity of 100 and about 50 µs at 100,000. A cache with many thousands of entries should use a map with a doubly linked list. With room for three and twelve page views, refreshing on read served 5 views from the cache and dropping by insert order served 4.

Memoisation is a cache keyed by arguments, and the key is where it goes wrong. `stableKey` writes each type in its own way, keeps `-0` and `NaN`, and sorts object properties so that two objects with the same content share a key. For a function, a `Map`, a `Date` or a class instance it throws, because a text form that loses the content would return another call's answer.

`has` is checked before `get`, so a function that returns `undefined` is still called only once.

For arguments that are objects with their own identity, key by the object with a `WeakMap`, which lets the entry go when the object does.

### The follow-up: your own linked list

[`createLinkedLru`](lru-cache-and-memoize.ts) is the answer interviewers usually mean. A `Map` finds the entry, and a doubly linked list keeps the order, so moving or dropping an entry changes a few pointers and never walks the cache. A spare head entry closes the ring, which removes the special cases for an empty list and for the two ends. A test runs both versions through the same random operations and expects the same keys after every step.

## The code

- [`createLru`](lru-cache-and-memoize.ts): recency from `Map` order
- [`jsonKey`, `stableKey` and `memoize`](lru-cache-and-memoize.ts): the key decides correctness

## Run it

```bash
npx tsx chapters/part-28/155-lru-cache-and-memoize/demo.ts
npx vitest run 155-lru
```

<!-- demo-output:start -->
```text
MODEL: a search box that revisits pages, and a memoised function
[1/2] Twelve page views, room for three
what gets dropped        views served from the cache
-----------------------  ---------------------------
the oldest insert        4 of 12                    
the least recently used  5 of 12                    
[2/2] Two different calls: which key can tell them apart?
arguments            JSON.stringify          stableKey
-------------------  ----------------------  ---------
undefined / null     same key: wrong answer  two keys 
NaN / null           same key: wrong answer  two keys 
-0 / 0               same key: wrong answer  two keys 
{a: undefined} / {}  same key: wrong answer  two keys 
two different Maps   same key: wrong answer  refuses  
with JSON keys, the second Map was answered "a", the keys of the first ("a")

RESULT: with room for 3, keeping what was used recently served 5 views against 4.
        JSON keys confused 5 of 5 pairs; stableKey confused 0.
```
<!-- demo-output:end -->

## Trade-offs

Building a key costs time that grows with the size of the arguments, and for a cheap function that can cost more than calling it again. A larger capacity gets more hits and holds more memory. Recency is a guess about the future: one long scan through new items pushes out everything useful. Caching also means serving old answers, so data that can change needs an expiry or a way to clear it.

**Model limits:** entries are counted, not measured, so ten huge values weigh the same as ten small ones. `stableKey` overflows on an object that refers to itself and treats a hole in an array as `undefined`. An array is keyed by its items only, so an array subclass or an extra property on an array is not noticed. Symbol keys are ignored.

## How it's done in production

- ECMAScript specification, [`Map` objects](https://tc39.es/ecma262/multipage/keyed-collections.html#sec-map-objects): iteration follows insertion order
- MDN, [`JSON.stringify()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/JSON/stringify): what is dropped or turned into `null`
- React, [`useMemo`](https://react.dev/reference/react/useMemo): caching one result, compared by dependency identity
- MDN, [`WeakMap`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/WeakMap): keys that do not keep objects alive

## Interview angle

1. Build an LRU cache with constant time operations. *Hint:* A map for lookup and a doubly linked list for order. *Follow-up:* When is a `Map` alone good enough?
2. Why must `get` change the cache? *Hint:* A read also counts as a use. *Follow-up:* What policy results if it does not?
3. What is wrong with `JSON.stringify` as a key? *Hint:* Several values share one text. *Follow-up:* How do you key a function argument?
4. A memoised function returns `undefined`. Does it run again? *Hint:* Ask whether the key exists, not whether the value is truthy. *Follow-up:* Which other values hit this bug?
5. How would you memoise a function that returns a promise? *Hint:* Cache the promise, and remove it if it rejects. *Follow-up:* What happens to two calls made together?
6. When does memoisation slow things down? *Hint:* When the key costs more than the work, or nothing repeats. *Follow-up:* How would you measure it?
7. How do you add expiry? *Hint:* Store the deadline with the value and take the clock as an argument. *Follow-up:* Who removes entries nobody reads?
8. How does `useMemo` differ from this? *Hint:* It keeps one result and compares dependencies by identity. *Follow-up:* May you rely on it for correctness?

## Red flags

- `JSON.stringify` as a key without knowing what it drops
- A cache with no capacity and no expiry
- Testing for a hit with the value's truthiness
- Caching a rejected promise
- Memoising a function that reads anything besides its arguments

## Challenges

1. **`createTtlLru`**: an LRU whose entries also expire, with the clock passed in.
2. **`memoizeAsync`**: callers that arrive while a call is running share it, and a failure is never kept.

```bash
npx vitest run --config vitest.challenges.config.ts 155-lru
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-28/155-lru-cache-and-memoize).

## Go further

- [Chapter 46](../../part-13/46-query-cache-and-invalidation/) (query cache): expiry and invalidation for server data
- [Chapter 156](../156-deep-clone/) (deep clone): what a cached object needs before you hand it out
