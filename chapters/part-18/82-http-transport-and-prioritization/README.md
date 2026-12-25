# 82 · HTTP Transport and Prioritization

> Level: L5 · Part 18 · Builds on: 03, 06

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/82-http-transport-and-prioritization/). Bug cases on this topic: [preconnect vs preload for Fonts](https://frontendcasebook.com/preconnect-fonts/).
<!-- casebook:end -->

## The problem

A team moves its product page from HTTP/1.1 to HTTP/2 and the largest contentful paint gets worse: 1832 ms before, 3569 ms after. Nothing else changed. On HTTP/1.1 the browser could only have six requests in flight, so the hero image, early in the document, was one of them. On HTTP/2 every request goes out over one connection as soon as it is discovered, and a server that ignores priorities splits the bandwidth equally among all of them, so the hero competes with 20 product images below the fold. Later the team turns on HTTP/3 and hears that it "fixes head-of-line blocking", without knowing what that means for their page.

## How it works

![Diagram: connections and streams, then priority scheduler, then packet loss](diagram.svg)

`page` lists the 31 resources: HTML, CSS, a 180 KB hero image, 6 async scripts, 20 product images and 2 fonts that are discovered only once the CSS arrives. Each has an RFC 9218 urgency (0 is most urgent) and an incremental flag: images can be shown as they arrive, so they share bandwidth; scripts and fonts are useless until complete, so they go one at a time. `load` simulates the page over 5 Mbps with an 80 ms round trip, millisecond by millisecond. HTTP/1.1 opens 6 connections, each carrying one request at a time; HTTP/2 multiplexes every request over one connection after a 2-round-trip TCP and TLS 1.3 setup; HTTP/3 does the same over QUIC with a 1-round-trip setup. `share` gives each millisecond's bandwidth to the most urgent streams, or equally to all of them when the server ignores priorities.

Ignoring priorities puts text on screen at 3452 ms and the hero at 3569 ms, the same moment the page completes. The browser's default priorities fix the text (672 ms) but not the hero, which is an image at the same urgency as the 20 below the fold: 3568 ms. `fetchpriority="high"` on the hero and `low` on the rest moves it to 880 ms; HTTP/3 saves one round trip on setup, for 800 ms. The total transfer is the same 2030 KB in every case, so the page completes between 3488 and 3571 ms whatever the setup: prioritisation changes the order, not the amount.

With 2% packet loss, a lost TCP packet holds back every byte behind it on the connection, whichever stream it belongs to, until the retransmission arrives a round trip later. QUIC recovers per stream. With strict priorities only one stream is in flight until the images below the fold start, so the cost to the hero is similar (943 ms against 863 ms), but on HTTP/2 a median of 19 of 31 resources wait for another stream's lost packet, against 0 on HTTP/3.

**Other origins.** The third comparison keeps HTTP/2, the browser's priorities and `fetchpriority`, and moves resources off the page's own origin. `loadOrigins` gives each origin its own connection, opened when the browser first needs it and paying the same 2-round-trip setup, and splits the link equally between the connections that have data to send (a model assumption). The server ranks streams only on its own connection ([RFC 9218 §10](https://www.rfc-editor.org/rfc/rfc9218.html#section-10)), so nothing ranks one connection against another. On one origin text renders at 672 ms and the hero at 880 ms. Images on a second origin wait for a new connection and then get half the link, because the async scripts on the first connection, which the server would have sent after the hero, keep the other half busy: text 800 ms, hero 1104 ms. Fonts on a font host are found only when the CSS arrives, so their setup starts late and text renders at 960 ms; the hero has the whole link meanwhile and finishes at 800 ms. `preconnect` in the HTML opens the font host's connection while the CSS downloads, which brings text to 800 ms but not to 672, because the fonts now share the link with the hero instead of going first. Moving both takes 3 connections, text at 1088 ms and the hero at 1232 ms. The bytes are the same, so the page completes at 3568 ms in every case.

## The code

- [`page`](http-transport-and-prioritization.ts): the page's resources with urgency, incremental flag and discovery order
- [`share`](http-transport-and-prioritization.ts): one millisecond of bandwidth, by priority or equally
- [`load`](http-transport-and-prioritization.ts): connections, setup, multiplexing, packet loss and head-of-line blocking
- [`loadOrigins`](http-transport-and-prioritization.ts): one HTTP/2 connection per origin, `preconnect`, and the link split between connections

## Run it

```bash
npx tsx chapters/part-18/82-http-transport-and-prioritization/demo.ts
npx vitest run 82-http-transport-and-prioritization
```

<!-- demo-output:start -->
```text
MODEL: a product page of 31 resources (2030 KB) over a 5 Mbps link with an 80 ms round trip; the hero image is the largest contentful paint
[1/3] Clean network: protocol, prioritisation and fetchpriority
setup                                                       text rendered (CSS and fonts)  largest contentful paint  page complete
----------------------------------------------------------  -----------------------------  ------------------------  -------------
HTTP/1.1, 6 connections                                     3515 ms                        1832 ms                   3571 ms
HTTP/2, server ignores priorities                           3452 ms                        3569 ms                   3569 ms
HTTP/2, browser default priorities                          672 ms                         3568 ms                   3568 ms
HTTP/2, fetchpriority high on the hero, low below the fold  672 ms                         880 ms                    3568 ms
HTTP/3, same priorities                                     592 ms                         800 ms                    3488 ms
[2/3] 2% packet loss: median of 25 loads, HTTP/2 over TCP against HTTP/3 over QUIC
protocol  largest contentful paint, clean  with 2% loss  page complete, clean  with 2% loss  resources held back by another stream's loss
--------  -------------------------------  ------------  --------------------  ------------  --------------------------------------------
HTTP/2    880 ms                           943 ms        3568 ms               3656 ms       19 of 31
HTTP/3    800 ms                           863 ms        3488 ms               3576 ms       0 of 31
[3/3] Images or fonts moved to other origins: one HTTP/2 connection each, fetchpriority on, clean network
where the resources live                      connections  text rendered (CSS and fonts)  largest contentful paint
--------------------------------------------  -----------  -----------------------------  ------------------------
everything on one origin                      1            672 ms                         880 ms
images on a second origin                     2            800 ms                         1104 ms
fonts on a font host                          2            960 ms                         800 ms
fonts on a font host, preconnect in the HTML  2            800 ms                         880 ms
images and fonts on two other origins         3            1088 ms                        1232 ms

RESULT: largest contentful paint 1832 ms on HTTP/1.1, 3569 ms on HTTP/2 without priorities, 3568 ms with default priorities, 880 ms with fetchpriority, 800 ms on HTTP/3; page complete stays between 3488 and 3571 ms.
        with 2% loss the median largest contentful paint is 943 ms on HTTP/2 and 863 ms on HTTP/3; the page completes at 3656 and 3576 ms, and 19 against 0 of 31 resources wait for another stream's lost packet.
        text renders at 672 ms and the hero at 880 ms on one origin; images on a second origin 800 and 1104 ms; fonts on a font host 960 ms, or 800 with preconnect; both moved 1088 and 1232 ms.
```
<!-- demo-output:end -->

## Trade-offs

Multiplexing removes HTTP/1.1's six-request limit, so requests stop queueing for a free connection and their round trips overlap, but it moves scheduling to the server: a server or CDN that ignores priorities can make the most important resource the last to finish. Priority hints help only if the browser knows what matters before layout, which is why `fetchpriority` and `<link rel="preload">` exist; marking too much as high priority returns you to equal sharing. HTTP/3 saves a round trip on new connections and isolates loss to one stream, which matters most on lossy, high-latency networks such as mobile, but it runs over UDP, which some networks block, so browsers fall back to HTTP/2 and both must be served. HTTP/2 server push, the old answer to discovery delay, was removed from Chrome; 103 Early Hints and preload cover the same need without pushing bytes the browser may already have.

Every origin beyond the first costs a connection setup and a share of the link that the server's priorities cannot reorder. After moving to HTTP/2, undo domain sharding: serve images from the page's own origin, or from one whose certificate also covers the page's host, so the browser may reuse the connection ([RFC 9113 §9.1.1](https://www.rfc-editor.org/rfc/rfc9113.html#section-9.1.1)). Self-host fonts when you can. When a font host is unavoidable, `preconnect` to it with `crossorigin`, since fonts load in anonymous mode and without the attribute the browser only looks up DNS ([web.dev: preconnect and dns-prefetch](https://web.dev/articles/preconnect-and-dns-prefetch)); here it saved 160 ms but still left text 128 ms behind one origin. Keep `preconnect` for the one or two origins on the critical path: MDN calls preconnecting many third-party domains counterproductive.

**Model limits:** bandwidth is fixed with no congestion control or slow start, every loss costs exactly one round trip, each QUIC packet carries one stream's data, the HTTP/1.1 queue is in discovery order, discovery happens when the parent resource finishes, and the hero is always the largest contentful paint; the origins comparison splits the link equally between busy connections with no slow start on a new one, has no DNS lookup, and finds a `preconnect` hint when the HTML finishes, the same moment as the images it would name. Real browsers also delay low-priority requests during the initial load and boost images once layout shows they are in the viewport; Chrome also starts the first five large images above the rest.

## How it's done in production

- [RFC 9218: extensible prioritization](https://www.rfc-editor.org/rfc/rfc9218.html): urgency, incremental and the `Priority` header
- [web.dev: Fetch Priority](https://web.dev/articles/fetch-priority): `fetchpriority` on images, scripts and fetches
- [RFC 9113: HTTP/2](https://www.rfc-editor.org/rfc/rfc9113.html), [RFC 9114: HTTP/3](https://www.rfc-editor.org/rfc/rfc9114.html) and [RFC 9000: QUIC](https://www.rfc-editor.org/rfc/rfc9000.html): the protocols themselves
- [Cloudflare: the road to QUIC](https://blog.cloudflare.com/the-road-to-quic/): head-of-line blocking and why QUIC runs over UDP
- [MDN: connection management in HTTP/1.x](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Connection_management_in_HTTP_1.x) and [MDN: evolution of HTTP](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Evolution_of_HTTP): what multiplexing replaced
- [Chrome: removing HTTP/2 push](https://developer.chrome.com/blog/removing-push), [MDN: 103 Early Hints](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/103) and [MDN: `preconnect`](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/rel/preconnect): starting work before the HTML says what it needs

## Interview angle

1. How can moving from HTTP/1.1 to HTTP/2 make the largest contentful paint worse? *Hint:* All requests share one connection; without prioritisation the hero shares bandwidth with every image: 1832 ms became 3569 ms. *Follow-up:* How would you check whether your CDN honours priorities?
2. Why did the browser's default priorities fix text rendering but not the hero? *Hint:* The browser knows CSS and fonts block rendering, but before layout the hero ranks no higher than the other early images: text at 672 ms, hero at 3568 ms. *Follow-up:* When does the browser raise an image's priority on its own?
3. What does `fetchpriority` change, and what does it not? *Hint:* It reorders: the hero went from 3568 to 880 ms, but the page still completed at 3568 ms because the bytes are the same. *Follow-up:* What happens if every image is marked high?
4. What is head-of-line blocking, and where does it still exist in HTTP/2? *Hint:* HTTP/2 removed it between requests but TCP delivers bytes in order, so one lost packet holds back every stream: 19 of 31 resources waited. *Follow-up:* Why did it cost the hero little here?
5. What does HTTP/3 improve for a page like this? *Hint:* One round trip less to set up (800 against 880 ms) and loss recovery per stream, so 0 resources wait for another's lost packet. *Follow-up:* Why must you still serve HTTP/2?
6. Should you keep an image shard after moving to HTTP/2? *Hint:* The shard's connection needs its own setup, and the server cannot rank its hero above the scripts on the main connection: the hero went from 880 to 1104 ms. *Follow-up:* When may the browser reuse one connection for two origins?
7. Does `preconnect` make a third-party font host as fast as self-hosting? *Hint:* It hides the setup but not the split: text rendered at 960 ms without it, 800 ms with it and 672 ms from the page's own origin. *Follow-up:* Why does a font preconnect need `crossorigin`?
8. How would you find which resource delays the largest contentful paint in the field? *Hint:* Use resource timing and the LCP entry's element and URL, then compare its request start, first byte and finish. *Follow-up:* What would you change if the delay is discovery rather than transfer?

## Red flags

- Assuming HTTP/2 or HTTP/3 makes request order irrelevant
- A CDN or server that ignores client priorities
- `fetchpriority="high"` on many resources at once
- Late-discovered critical resources (fonts behind CSS, hero images set from JavaScript)
- Domain sharding left over from HTTP/1.1, which splits one connection's prioritisation across several

## Challenges

1. **`parsePriority`**: parse the RFC 9218 `Priority` header: urgency 0 to 7 with default 3, incremental with default false, last value wins, parameters and unknown keys ignored, invalid values ignored.
2. **`allocate`**: share one round of bandwidth: lower urgency first, sequential streams in order, incremental streams split what is left equally, with any share a stream cannot use passed on to the others.

```bash
npx vitest run --config vitest.challenges.config.ts 82-http-transport-and-prioritization
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-18/82-http-transport-and-prioritization).

## Go further

- [Chapter 03](../../part-01/03-critical-rendering-path/) (critical rendering path): which resources block the first render
- [Chapter 06](../../part-02/06-http-cache-headers/) (HTTP cache headers): the requests that never reach the network
- [Chapter 07](../../part-02/07-request-waterfalls/) (request waterfalls): discovery chains that priorities cannot fix
- [Chapter 81](../81-cdn-and-edge-architecture/) (CDN and edge architecture): the edge that schedules these responses
