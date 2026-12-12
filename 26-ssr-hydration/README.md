# 26 · SSR & Hydration

> Level: L4 · Part 6 · Builds on: 03, 25

> Server HTML vs client render; mismatch counters.

## The problem

A server-rendered page ships HTML that the browser paints before any JavaScript runs. Hydration then attaches handlers by re-rendering on the client and expecting the same output. If the client render reads `Date.now()` or `Math.random()`, or touches `window` on first render, it produces different HTML, and the framework must discard or patch the server markup: wasted work, flicker and sometimes broken interactivity.

## How it works

![Diagram](../assets/26-ssr-hydration.svg)

`createHydrationModel().hydrate(serverHtml, clientRender, props)` runs the client render function and compares its output with the server HTML using a checksum and a coarse text-node diff. It returns `mismatches`, whether it threw, and both HTML strings. `renderWithNow` embeds a clock value in the markup, so a drifting clock produces a mismatch, while `renderStable` embeds a fixed value and always matches. In the demo a drifting clock yields 1 mismatch, stable inputs yield 0, and ten renders that read a random value yield 10.

## The code

- [`createHydrationModel`](ssr-hydration.ts), [`renderWithNow`](ssr-hydration.ts)

## Run it

```bash
npx tsx 26-ssr-hydration/demo.ts
npx vitest run 26-ssr-hydration
```

<!-- demo-output:start -->
```text
SIMULATION: SSR HTML vs client render — Date.now / random mismatches
[1/3] Mismatch counters
case                     mismatches
-----------------------  ----------
Date.now in render       1         
fixed seed / stable      0         
Math.random ×10 renders  10        
[2/3] What changed
  Non-deterministic render inputs diverge server HTML from client.
  Identical inputs checksum-match → 0 mismatches.
[3/3] What the numbers mean
  Guard browser-only values or suppressHydrationWarning for known hosts.

RESULT: Date.now → 1 mismatch(es); stable → 0; random×10 → 10.
        Identical render inputs ⇒ 0 hydration mismatches.
```
<!-- demo-output:end -->

## Trade-offs

SSR improves first paint and crawlability but adds server cost, a TTFB dependency on data, and hydration CPU on the client, which can hurt INP on mid-tier phones. Static generation or incremental regeneration removes per-request server work for pages that rarely change. Streaming sends the shell early so LCP does not wait for the slowest data, and selective hydration lets interactive islands wake up before heavy ones.

**Model limits:** a checksum and a coarse text diff between two HTML strings; it omits attribute and whitespace differences, selective hydration and the cost of hydration itself.

## How it's done in production

- web.dev [Rendering on the Web](https://web.dev/articles/rendering-on-the-web): SSR, static, streaming and client rendering compared
- React [`hydrateRoot`](https://react.dev/reference/react-dom/client/hydrateRoot): what React expects to match and what it does on a mismatch
- React [`renderToPipeableStream`](https://react.dev/reference/react-dom/server/renderToPipeableStream): streaming the shell, then Suspense boundaries
- web.dev [Time to First Byte](https://web.dev/articles/ttfb): the cost SSR adds before any HTML arrives

## Interview angle

1. When do you server-render a page? *Hint:* When first paint, crawlability or link previews matter and the data is fast enough that TTFB does not erase the gain. *Follow-up:* When not?
2. What is a hydration mismatch, and how does the demo produce one? *Hint:* The client render produces different HTML from the server, such as from Date.now or Math.random, which the demo counts as 1 and 10 mismatches. *Follow-up:* How would you fix the Date.now case?
3. How does streaming SSR improve LCP? *Hint:* The server flushes the shell and fast regions first, so the browser can paint the LCP element before slow data finishes. *Follow-up:* What does the user see if the slow region fails?
4. What is the mental model for selective or progressive hydration? *Hint:* Hydrate interactive islands in priority order, such as navigation before ads, so user input is handled sooner. *Follow-up:* What if the user clicks an island that has not hydrated yet?
5. What are the caching pitfalls of auth-gated SSR? *Hint:* Personalised HTML must not be cached under a shared key, so vary on the session or render a static shell and fetch private data on the client. *Follow-up:* How would a CDN key include the auth state safely?
6. How do you load client-only libraries in a server-rendered page? *Hint:* Load them dynamically after hydration or behind a client-only boundary, so the first client render matches the server. *Follow-up:* What layout shift does a late client-only widget cause?
7. When do SSG or ISR beat SSR for product pages? *Hint:* When content changes rarely, a prebuilt or incrementally regenerated page serves from the edge with no per-request render. *Follow-up:* How do you revalidate when content changes?
8. How do you weigh TTFB against hydration CPU on mid-tier phones? *Hint:* Measure server TTFB and client hydration time on a throttled mid-tier device and compare with a client-only baseline. *Follow-up:* Which metric moves first if hydration is too heavy?

## Red flags

- Reading window, localStorage or the current time during the first client render without a guard
- Choosing SSR for SEO without measuring TTFB and LCP against a client-only build
- Caching auth-dependent HTML under a shared CDN key
- Writing random or time-based values into server HTML

## Challenges

1. **`createStreamingHydration`**: accept chunks with `pushChunk`, and expose the in-order `flushed()` HTML and `chunkCount()`.
2. **`createSelectiveHydration`**: `register(id, { priority })` islands and return the next one to hydrate from `next()`, lowest priority number first.

```bash
npx vitest run --config vitest.challenges.config.ts 26-ssr-hydration
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/26-ssr-hydration).

## Go further

- [Chapter 03](../03-critical-rendering-path/) (critical rendering path): what the browser does with the HTML it receives
- [Chapter 17](../17-code-splitting/) (code splitting): the chunks the server and client must agree on
- [Chapter 24](../24-csp-and-trusted-types/) (CSP and Trusted Types): per-response nonces with SSR
- [Chapter 31](../31-react-concurrent-model/) (React concurrent model): Suspense boundaries and selective hydration
