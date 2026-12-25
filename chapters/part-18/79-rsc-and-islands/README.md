# 79 · Server Components and Islands

> Level: L5 · Part 18 · Builds on: 17, 26, 31

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/79-rsc-and-islands/). Bug cases on this topic: [Million-Row Export Without Freezing Chrome](https://frontendcasebook.com/csv-export-main-thread/), [Third-Party Scripts and Main Thread](https://frontendcasebook.com/defer-third-party/), [Server vs Client Component Boundary](https://frontendcasebook.com/server-components-boundary/).
<!-- casebook:end -->

## The problem

A product page is server-rendered, so the HTML arrives quickly, and then the browser downloads the code for every component on the page, plus the data they were rendered from, and hydrates all 1,220 nodes. Only five things on the page respond to input: the search box, the gallery, the add-to-cart button, the review filter and a carousel. Full hydration ships 327 KB and keeps a mid-range phone's main thread busy for 445 ms to make 160 nodes interactive. Meanwhile the server waits 900 ms for the slowest data source (reviews) before it sends anything, so the shell, which was ready at 40 ms, also arrives at 900 ms.

## How it works

![Diagram: server-rendered HTML, then client boundaries, then streamed chunks](diagram.svg)

`PAGE` describes the page as components with node counts, code size, the size of the data they render from, and whether they are interactive. `cost` prices three strategies. Full hydration ships the framework runtime, every component's code and all their data, and hydrates every node: 327 KB, 1,220 nodes, 445 ms. Islands render everything on the server and ship a tiny loader plus only the interactive components and their props: 106 KB, 160 nodes, 109 ms. Server components also keep non-interactive components on the server and hydrate only client components, but they ship the framework runtime and a serialized description of the server-rendered tree so the client can update it without a full reload: 211 KB, 160 nodes, 192 ms. Server components cost more than islands here because the page is mostly static; they pay off when navigation and updates happen on the client.

The props passed from server code into a client component must survive serialization. `findUnserializable` walks them: plain data, dates, maps, sets and `Symbol.for` symbols cross; functions, other symbols, class instances and null-prototype objects do not (React also accepts Server Functions, promises and typed arrays, which the model does not handle). 3 of the page's 8 props fail: a `Money` class instance, an `onAdd` handler and an `Intl.NumberFormat` formatter. `streaming` compares waiting for all data with streaming each Suspense boundary as its data arrives: the shell arrives at 40 ms and product details at 120 ms instead of everything at 900 ms.

## The code

- [`PAGE`, `cost`, `RUNTIME_KB`](rsc-and-islands.ts): bytes, hydrated nodes and main-thread time by strategy
- [`findUnserializable`](rsc-and-islands.ts): which props cannot cross a client boundary
- [`streaming`](rsc-and-islands.ts): when each part of the page arrives, blocking against streamed
- [`randomPage`](rsc-and-islands.ts): random component trees for the property test

## Run it

```bash
npx tsx chapters/part-18/79-rsc-and-islands/demo.ts
npx vitest run 79-rsc-and-islands
```

<!-- demo-output:start -->
```text
MODEL: a product page of 1220 DOM nodes; 5 components are interactive (search, gallery, add to cart, review filter, carousel)
[1/3] What each rendering strategy ships and hydrates
strategy           JavaScript and data  nodes hydrated  main thread on a mid-range phone
-----------------  -------------------  --------------  --------------------------------
full hydration     327 KB               1220            445 ms
islands            106 KB               160             109 ms
server components  211 KB               160             192 ms
[2/3] Props passed from server-rendered code into client components
prop                   crosses the boundary  problem
---------------------  --------------------  -----------------------------------
gallery images         yes                   -
add to cart: price     no                    props.price: Money instance
add to cart: handler   no                    props.onAdd: function
review filter: tags    yes                   -
review filter: counts  yes                   -
carousel: formatter    no                    props.format: NumberFormat instance
carousel: items        yes                   -
search box: config     yes                   -
[3/3] Server rendering with three slow data sources: wait for all, or stream each Suspense boundary
part             arrives when waiting for everything  arrives when streamed
---------------  -----------------------------------  ---------------------
shell            900 ms                               40 ms
product details  900 ms                               120 ms
recommendations  900 ms                               600 ms
reviews          900 ms                               900 ms

RESULT: full hydration ships 327 KB and hydrates 1220 nodes; islands 106 KB and 160; server components 211 KB and 160 (main thread 445, 109 and 192 ms).
        3 of 8 props cannot cross a client boundary (a function and two class instances); streaming shows the shell at 40 ms and product details at 120 ms instead of 900 ms.
```
<!-- demo-output:end -->

## Trade-offs

Full hydration is the simplest model and makes every later interaction a client-side update, which suits app-like pages where most of the screen is interactive. Islands are cheapest for content pages with a few widgets, but islands cannot easily share state or survive client-side navigation without extra machinery. Server components keep data fetching and heavy dependencies on the server and allow client-side navigation, at the cost of a framework runtime, a serialized tree for every navigation, and a boundary rule developers must learn: anything passed to a client component must be serializable, and anything a client component imports becomes client code. Streaming makes the first paint independent of the slowest data source, but the page shows fallbacks that later change, so each Suspense boundary needs a placeholder of the right size (chapter 18).

**Model limits:** costs are linear (0.8 ms per KB to parse and compile, 0.15 ms per hydrated node), the runtimes are fixed sizes, the islands use no UI framework (Astro also sends React, Svelte or the like once per page when islands are written in one), the serialized server tree costs a fixed amount per node, compression is ignored, and streamed parts arrive and show exactly when their data does (React 19.2 and later reveal them at most once every 300 ms, counting from the shell's paint). Real frameworks also split code per route and cache the serialized tree.

## How it's done in production

- [React: Server Components](https://react.dev/reference/rsc/server-components) and [`'use client'`](https://react.dev/reference/rsc/use-client): the boundary and the [serializable types](https://react.dev/reference/rsc/use-client#serializable-types) props must be
- [Next.js: server and client components](https://nextjs.org/docs/app/getting-started/server-and-client-components): placing boundaries and passing server content as children
- [Astro: islands architecture](https://docs.astro.build/en/concepts/islands/) and [Jason Miller: islands architecture](https://jasonformat.com/islands-architecture/): static HTML with independently hydrated widgets
- [React: `renderToPipeableStream`](https://react.dev/reference/react-dom/server/renderToPipeableStream) and [`Suspense`](https://react.dev/reference/react/Suspense): streaming each boundary's HTML as its data is ready
- [Qwik: resumability](https://qwik.dev/docs/concepts/resumable/): skipping hydration by serializing listeners and state
- [web.dev: rendering on the web](https://web.dev/articles/rendering-on-the-web): the full range from static rendering to client rendering

## Interview angle

1. Why does a server-rendered page still feel slow to become interactive? *Hint:* Hydration downloads and runs every component's code and re-renders every node: 327 KB and 445 ms of main thread to make 160 nodes interactive. *Follow-up:* How would you measure that in the field?
2. How do islands reduce that cost? *Hint:* Only interactive components ship and hydrate, so the rest stays static HTML: 106 KB and 160 nodes. *Follow-up:* How do two islands share state?
3. How are server components different from islands? *Hint:* They also keep static components on the server, but ship the framework and a serialized tree so the client can navigate and update without reloading: 211 KB here. *Follow-up:* When do server components beat islands?
4. Which props cannot be passed to a client component, and why? *Hint:* Ordinary functions, unregistered symbols and class instances cannot be serialized across the boundary: 3 of 8 props failed, including an onAdd handler. *Follow-up:* How do you give a client component a server action instead?
5. Where would you place client boundaries on a page? *Hint:* As low as possible, at the topmost interactive component, and pass server-rendered content into client components as children. *Follow-up:* What happens to a server component imported by a client component?
6. What does streaming server rendering change? *Hint:* The shell and fast parts flush as soon as their data is ready: shell at 40 ms and details at 120 ms instead of 900 ms for everything. *Follow-up:* What do fallbacks cost in layout shift?
7. How would you migrate a fully hydrated app towards server components? *Hint:* Route by route, starting with content-heavy pages, moving data fetching to the server and marking interactive leaves as client components. *Follow-up:* What breaks in tests and tooling?
8. When is full hydration the right choice? *Hint:* When most of the screen is interactive and updates often, like an editor or dashboard, so there is little static content to skip. *Follow-up:* What would you still keep on the server?

## Red flags

- `'use client'` at the top of the page or layout "to make it work"
- Passing event handlers or class instances from server code into client components
- Hydrating large static sections such as articles or footers
- Server rendering that waits for the slowest data source before sending anything
- Suspense fallbacks with no reserved size

## Challenges

1. **`placeBoundaries`**: put a client boundary on each topmost interactive component, keep content passed in as a slot on the server, give slotted interactive components their own boundary, and total the client code.
2. **`streamOrder`**: given nested Suspense boundaries with data-ready times, return when each one flushes: never before its own data, never before its parent, parents before children at the same time.

```bash
npx vitest run --config vitest.challenges.config.ts 79-rsc-and-islands
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-18/79-rsc-and-islands).

## Go further

- [Chapter 17](../../part-04/17-code-splitting/) (code splitting): splitting what does ship to the client
- [Chapter 26](../../part-06/26-ssr-hydration/) (SSR and hydration): what hydration has to match
- [Chapter 31](../../part-07/31-react-concurrent-model/) (React concurrent model): Suspense and transitions on the client
- [Chapter 18](../../part-04/18-images-and-cls/) (images and CLS): reserving space for content that arrives later
