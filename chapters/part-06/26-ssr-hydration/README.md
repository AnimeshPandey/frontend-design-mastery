# 26 · SSR & Hydration

> Level: L4 · Part 6 · Builds on: 03, 25

> Server HTML vs client render; mismatch counters.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/26-ssr-hydration/). Bug cases on this topic: [Edge SSR and the Cold Start Users Feel](https://frontendcasebook.com/edge-ssr-cold-start/), [Islands vs Full Hydration on Marketing Pages](https://frontendcasebook.com/partial-hydration-islands/), [Two Trees: Hydration Explained](https://frontendcasebook.com/hydration-two-trees/), [Server vs Client Component Boundary](https://frontendcasebook.com/server-components-boundary/).
<!-- casebook:end -->

## The problem

A server-rendered page ships HTML that the browser can paint before any JavaScript runs. Hydration then attaches handlers by re-rendering on the client and expecting the same output. If the client render reads `Date.now()` or `Math.random()`, or touches `window` on first render, it produces different HTML, and the framework must discard or patch the server markup: wasted work, flicker and sometimes broken interactivity.

## How it works

![Diagram: SSR, then hydrate, then match](diagram.svg)

`createHydrationModel().hydrate(serverHtml, clientRender, props)` runs the client render function and compares its output with the server HTML: an exact string match, then a coarse text-node diff (`checksum` hashes either string). It returns `mismatches`, whether it threw, and both HTML strings. `renderWithNow` embeds a clock value in the markup, so a drifting clock produces a mismatch, while `renderStable` embeds a fixed value and always matches. In the demo a drifting clock yields 1 mismatch, stable inputs yield 0, and ten renders that read a random value yield 10.

The third comparison asks what hydration costs the user. `visits` draws 10,000 page loads with round trips from 50 ms up and phones one to four times slower than the fastest, on a 2 Mbps link, and `loadTimeline` places the largest paint (LCP) and the moment the page responds to input for each rendering mode. Client-side rendering waited for 400 KB of JavaScript and then the data, so LCP p75 was 4215 ms, but the page worked as soon as it appeared. Server rendering painted at 583 ms p75 and a static page from the edge at 433 ms, yet both still needed the same JavaScript plus hydration before a button responded (p75 4310 and 4160 ms), so 87.8% of first taps, made on average 1.5 s after the content showed, landed on a page that looked ready and did nothing. Server rendering that ships JavaScript only for the interactive islands kept LCP at 583 ms, became interactive at 1097 ms p75 and cut those taps to 25%.

## The code

- [`createHydrationModel`](ssr-hydration.ts), [`renderWithNow`](ssr-hydration.ts)

## Run it

```bash
npx tsx chapters/part-06/26-ssr-hydration/demo.ts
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
[3/3] Four rendering modes over 10,000 visits on phones of mixed speed
rendering                                      LCP p75 ms  interactive p75 ms  first tap before hydration
---------------------------------------------  ----------  ------------------  --------------------------
client-side rendering                          4215        4215                0%
server rendering per request                   583         4310                87.8%
static page built ahead, from the edge         433         4160                87.8%
server rendering, JavaScript only for islands  583         1097                25%

RESULT: Date.now → 1 mismatch(es); stable → 0; random×10 → 10.
        Identical render inputs ⇒ 0 hydration mismatches.
        LCP p75: client 4215 ms, server 583, static 433; server rendering left 87.8% of first taps on a page not yet hydrated, islands 25% (interactive p75 1097 ms).
```
<!-- demo-output:end -->

## Trade-offs

SSR improves first paint and crawlability but adds server cost, a TTFB dependency on data, and hydration CPU on the client, which can hurt INP on mid-tier phones. Static generation or incremental regeneration removes per-request server work for pages that rarely change. Streaming sends the shell early so LCP need not wait for the slowest data, and selective hydration lets interactive islands wake up before heavy ones.

Server rendering moves the paint earlier, not the interactivity: the gap between the two is where taps are lost, and it grows with the JavaScript a page hydrates. Shrinking what hydrates (islands, server components) closes the gap; links and forms that work as plain HTML make the gap harmless for the actions they cover.

**Model limits:** an exact match and a coarse text diff between two HTML strings; an attribute or whitespace difference counts as one mismatch without saying where, and it omits selective hydration. The rendering comparison uses one network speed, a fixed JavaScript cost per KB and one first tap per visit, and ignores caching, streaming and links or forms that work before hydration.

## How it's done in production

- web.dev [Rendering on the Web](https://web.dev/articles/rendering-on-the-web): SSR, static, streaming and client rendering compared
- React [`hydrateRoot`](https://react.dev/reference/react-dom/client/hydrateRoot): what React expects to match and what it does on a mismatch
- React [`renderToPipeableStream`](https://react.dev/reference/react-dom/server/renderToPipeableStream): streaming the shell, then Suspense boundaries
- web.dev [Time to First Byte](https://web.dev/articles/ttfb): the cost SSR adds before any HTML arrives

## Interview angle

1. When do you server-render a page? *Hint:* When first paint, crawlability or link previews matter: LCP p75 fell from 4215 ms with client-side rendering to 583 ms. *Follow-up:* When would you not?
2. What is a hydration mismatch, and how does the demo produce one? *Hint:* The client render differs from the server HTML, as with `Date.now` (1 mismatch) or `Math.random` in ten renders (10). *Follow-up:* How would you fix the `Date.now` case?
3. Does server rendering make a page interactive sooner? *Hint:* No: it still hydrated the same 400 KB, so the page responded at about 4.3 s p75 and 87.8% of first taps did nothing. *Follow-up:* How would you measure those lost taps in the field?
4. How do islands change the picture? *Hint:* Shipping JavaScript only for the interactive parts kept LCP at 583 ms, made the page interactive at 1097 ms p75 and cut lost taps to 25%. *Follow-up:* What state is hard to share between islands?
5. When do SSG or ISR (static generation, incremental regeneration) beat per-request rendering? *Hint:* When content changes rarely: the edge page painted at 433 ms p75 with no render per request, at the cost of content as old as the last build. *Follow-up:* How do you revalidate when content changes?
6. How does streaming SSR improve LCP? *Hint:* The server flushes the shell and fast regions first, so the LCP element paints before slow data finishes (challenge 1 orders the chunks). *Follow-up:* What does the user see if a slow region fails?
7. What is the idea behind selective hydration? *Hint:* Hydrate interactive regions in priority order, and hydrate first the one the user touches (challenge 2). *Follow-up:* What happens to a click on a region not yet hydrated?
8. What are the caching risks of auth-gated SSR? *Hint:* Personalised HTML must never be cached under a shared key: vary on the session, or serve a static shell and fetch private data on the client. *Follow-up:* How would a CDN key carry auth state safely?

## Red flags

- Reading window, localStorage or the current time during the first client render instead of in an effect after hydration
- Choosing SSR for SEO without measuring TTFB and LCP against a client-only build
- Caching auth-dependent HTML under a shared CDN key
- Writing random or time-based values into server HTML without sending the same values to the client

## Challenges

1. **`createStreamingHydration`**: accept chunks with `pushChunk`, and expose the in-order `flushed()` HTML and `chunkCount()`.
2. **`createSelectiveHydration`**: `register(id, { priority })` islands and return the next one to hydrate from `next()`, lowest priority number first.

```bash
npx vitest run --config vitest.challenges.config.ts 26-ssr-hydration
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-06/26-ssr-hydration).

## Go further

- [Chapter 03](../../part-01/03-critical-rendering-path/) (critical rendering path): what the browser does with the HTML it receives
- [Chapter 17](../../part-04/17-code-splitting/) (code splitting): the chunks the server and client must agree on
- [Chapter 24](../../part-05/24-csp-and-trusted-types/) (CSP and Trusted Types): per-response nonces with SSR
- [Chapter 31](../../part-07/31-react-concurrent-model/) (React concurrent model): Suspense boundaries and transitions
