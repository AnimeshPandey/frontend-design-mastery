# 77 · Cross-Origin Isolation

> Level: L5 · Part 17 · Builds on: 36

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/77-cross-origin-isolation/).
<!-- casebook:end -->

## The problem

A photo editor wants its WebAssembly image filter to use 8 threads, which needs `SharedArrayBuffer`, which browsers only expose to cross-origin isolated pages. Since Spectre, a page that may share a process with other sites' data gets neither shared memory nor the finest timers, because both speed up attacks that read memory the script should not see. Isolation takes two response headers (Chromium also offers a one-header alternative, `Document-Isolation-Policy`). Turn them on as documented and the filter drops from 800 ms to 115 ms, but 4 of the page's 9 subresources and embeds stop loading (the image CDN, the analytics script, user avatars and the video player) and both the sign-in and payment popups stop reporting back. Turning on COEP without COOP breaks the embeds and still leaves the page not isolated.

## How it works

![Diagram: COOP + COEP headers, then subresource checks, then SharedArrayBuffer](diagram.svg)

A page in a secure context (HTTPS or localhost) is cross-origin isolated when it sends `Cross-Origin-Opener-Policy: same-origin`, which puts it in its own browsing context group away from cross-origin windows, and `Cross-Origin-Embedder-Policy` with `require-corp` or `credentialless`, which controls what it may embed. `isolated` encodes that rule. `load` applies COEP to one resource: same-origin resources load (same-origin iframes and workers must still send COEP themselves, which the model assumes); a resource fetched in CORS mode needs CORS headers; a no-cors image or script from another origin needs a `Cross-Origin-Resource-Policy` header that allows it under `require-corp`, while `credentialless` loads it anyway but without cookies; a cross-origin iframe needs its own COEP and CORP headers or the `credentialless` iframe attribute.

`PAGE` lists the 9 resources. Under `require-corp`, 4 are blocked; `FIXES` gives the change for each: a CORP header on the CDNs the team owns, the `crossorigin` attribute on the analytics script whose vendor already sends CORS headers, and a credentialless iframe for the video player. `credentialless` alone blocks only 1, the video iframe. `brokenFlows` counts flows that rely on `window.opener`: COOP `same-origin` severs it for cross-origin popups, so both break until they become redirects. `same-origin-allow-popups` keeps the popups working but does not isolate the page. With the fixes and redirect flows, 0 resources are blocked and 0 flows broken, and the page keeps its 115 ms filter.

**Three engines.** The first two comparisons assume a browser with both `credentialless` features, which today means Chromium; the third asks whether the plan holds in Firefox and Safari. `ENGINES` describes each engine by the two features that differ, as [MDN's compatibility data](https://github.com/mdn/browser-compat-data/blob/main/http/headers/Cross-Origin-Embedder-Policy.json) lists them: COEP `credentialless` is in Chrome 96 and Firefox 119 and later but not in Safari, and the [`credentialless` iframe attribute](https://github.com/mdn/browser-compat-data/blob/main/html/elements/iframe.json) is only in Chrome 110 and later. `acrossEngines` applies each plan in each engine, always with COOP `same-origin` and redirect flows. An engine without COEP `credentialless` keeps the default `unsafe-none` ([WebKit's parser](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/loader/CrossOriginEmbedderPolicy.cpp) accepts the value only when the feature is switched on), and one without the attribute ignores it. Without fixes, `require-corp` blocks 4 embeds in all three engines. `credentialless` blocks 1 in Chromium and Firefox; in Safari it blocks nothing, but the page is not isolated and the filter stays at 800 ms. The chapter's fixes reach 0 blocked only in Chromium: Firefox and Safari still block the video player, whose fix was the attribute, and adding COEP `credentialless` to the fixes leaves Firefox blocking it and Safari at 800 ms. Only when the video vendor serves its player with COEP and CORP, as the payment iframe already does, are all 3 engines isolated with nothing blocked.

## The code

- [`isolated`, `load`, `Resource`](cross-origin-isolation.ts): the isolation rule and how COEP treats each kind of resource
- [`PAGE`, `FIXES`, `fixed`](cross-origin-isolation.ts): a real-looking page and the change that unblocks each resource
- [`FLOWS`, `brokenFlows`](cross-origin-isolation.ts): popup flows that COOP breaks
- [`filterTime`](cross-origin-isolation.ts): what shared memory buys the wasm filter
- [`ENGINES`, `ENGINE_PLANS`, `acrossEngines`](cross-origin-isolation.ts): the same plans in Chromium, Firefox and Safari

## Run it

```bash
npx tsx chapters/part-17/77-cross-origin-isolation/demo.ts
npx vitest run 77-cross-origin-isolation
```

<!-- demo-output:start -->
```text
MODEL: a product page with 9 subresources and embeds, 2 popup flows, and a wasm image filter that can use 8 threads
[1/3] What each header configuration gives and breaks
headers                                            crossOriginIsolated  SharedArrayBuffer  embeds blocked (of 9)  popup flows broken (of 2)  image filter
-------------------------------------------------  -------------------  -----------------  ---------------------  -------------------------  ------------
no headers                                         false                missing            0                      0                          800 ms
COEP require-corp only                             false                missing            4                      0                          800 ms
COOP same-origin-allow-popups + COEP require-corp  false                missing            4                      0                          800 ms
COOP same-origin + COEP require-corp               true                 available          4                      2                          115 ms
COOP same-origin + COEP credentialless             true                 available          1                      2                          115 ms
COOP same-origin + COEP require-corp, after fixes  true                 available          0                      0                          115 ms
[2/3] Embed report under COEP require-corp, with the change that unblocks each one
resource                     kind    site         status   fix
---------------------------  ------  -----------  -------  ------------------------------------------------------------
app bundle                   script  same-origin  ok       -
image CDN (img.example.com)  img     same-site    blocked  send Cross-Origin-Resource-Policy: same-site
web font                     font    cross-site   ok       -
partner product photos       img     cross-site   ok       -
analytics script             script  cross-site   blocked  load with crossorigin; the vendor already sends CORS headers
user avatars (uploads CDN)   img     cross-site   blocked  send Cross-Origin-Resource-Policy: cross-origin
video player iframe          iframe  cross-site   blocked  add the credentialless attribute to the iframe
payment iframe               iframe  cross-site   ok       -
image-filter worker (wasm)   worker  same-origin  ok       -
[3/3] The same plans in three browser engines, with COOP same-origin and popups as redirects: image filter time and embeds blocked
COEP and fixes                                                   Chromium           Firefox            Safari             engines isolated with nothing blocked (of 3)
---------------------------------------------------------------  -----------------  -----------------  -----------------  --------------------------------------------
require-corp, no fixes                                           115 ms, 4 blocked  115 ms, 4 blocked  115 ms, 4 blocked  0
credentialless, no fixes                                         115 ms, 1 blocked  115 ms, 1 blocked  800 ms, 0 blocked  0
require-corp, the fixes above                                    115 ms, 0 blocked  115 ms, 1 blocked  115 ms, 1 blocked  1
credentialless, the fixes above                                  115 ms, 0 blocked  115 ms, 1 blocked  800 ms, 0 blocked  1
require-corp, the fixes above, video vendor sends COEP and CORP  115 ms, 0 blocked  115 ms, 0 blocked  115 ms, 0 blocked  3

RESULT: COOP same-origin + COEP require-corp makes the page cross-origin isolated but blocks 4 of 9 embeds and breaks 2 of 2 popup flows; credentialless blocks 1; after the fixes and redirect flows, 0 and 0.
        SharedArrayBuffer exists only when isolated: the image filter takes 800 ms on one thread and 115 ms on 8; COEP alone, or COOP same-origin-allow-popups, leaves the page not isolated.
        in three engines the fixes above leave Chromium 0, Firefox 1, Safari 1 blocked, since only Chromium has the credentialless iframe attribute; credentialless leaves Safari not isolated at 800 ms; with the video vendor sending COEP and CORP, 3 of 3 engines are isolated with nothing blocked.
```
<!-- demo-output:end -->

## Trade-offs

Isolation is worth its cost only for features that need it: `SharedArrayBuffer` for threaded WebAssembly or shared-memory workers, precise memory measurement, and finer timers. Every page that gets it must keep every embed compatible, which turns each new third party into a header negotiation, and third parties that cannot send CORP or COEP need `credentialless`, which strips their cookies and is not yet in every browser: Safari lacks COEP `credentialless`, and only Chromium has the iframe attribute. COOP `same-origin` breaks any integration that talks through `window.opener`, so popup sign-in and payment flows move to redirects or to a same-origin relay page. One compromise is to isolate only the routes that need shared memory, such as the editor, and leave the rest of the site alone, accepting that navigation between them crosses a browsing context group. Roll out with the report-only headers first: they report what would break without breaking it.

Test an isolation plan in every engine you support, not only the one you develop in. Build the baseline on `require-corp`, with CORP or COEP sent by whoever owns each embed: it is the only plan here that isolates the page with nothing blocked in all 3 engines. Treat `credentialless`, the header and the attribute, as a fallback for third parties that will not change, and expect it to cost Safari users the 115 ms filter. Check `crossOriginIsolated` at run time and keep the single-thread path, since `SharedArrayBuffer` is not defined on a page that is not isolated, and in Safari a `credentialless` page is not.

**Model limits:** the resource rules cover images, scripts, fonts, workers and iframes only; same-origin resources are assumed to carry the right headers; the filter's speed-up is a fixed formula, not a measurement; the first two comparisons assume an engine with both `credentialless` features, and the engine comparison reduces each engine to those two features at current desktop versions (Firefox for Android lacks COEP `credentialless`), leaves out `Document-Isolation-Policy`, and assumes the code checks `crossOriginIsolated` and falls back to one thread.

## How it's done in production

- [web.dev: making your website cross-origin isolated](https://web.dev/articles/coop-coep) and [why you need it](https://web.dev/articles/why-coop-coep): the step-by-step rollout and the Spectre background
- [MDN: `Cross-Origin-Embedder-Policy`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy), [`Cross-Origin-Opener-Policy`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Opener-Policy) and [`Cross-Origin-Resource-Policy`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Resource-Policy): values and browser support, and [`Cross-Origin-Embedder-Policy-Report-Only`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Embedder-Policy-Report-Only) for the report-only rollout
- [MDN: `crossOriginIsolated`](https://developer.mozilla.org/en-US/docs/Web/API/Window/crossOriginIsolated) and [`SharedArrayBuffer`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer): how to check isolation at run time and what it enables
- [Chrome: COEP credentialless](https://developer.chrome.com/blog/coep-credentialless-origin-trial) and [iframe credentialless](https://developer.chrome.com/blog/iframe-credentialless): embedding third parties that cannot send the headers
- [HTML standard: cross-origin opener policies](https://html.spec.whatwg.org/multipage/browsers.html#cross-origin-opener-policies): exactly when COOP severs `window.opener`

## Interview angle

1. Why can't every page use `SharedArrayBuffer`? *Hint:* Shared memory makes a precise timer, and with Spectre a precise timer helps a script read memory from other sites in the same process, so browsers require cross-origin isolation first. *Follow-up:* What else does isolation enable?
2. Which headers make a page cross-origin isolated? *Hint:* COOP same-origin plus COEP require-corp or credentialless; COEP alone or COOP same-origin-allow-popups leaves crossOriginIsolated false. *Follow-up:* How do you check it in code?
3. What breaks when you turn on COEP require-corp? *Hint:* Cross-origin no-cors resources without a CORP header and iframes without their own COEP and CORP: 4 of 9 embeds here. *Follow-up:* How would you find them before shipping?
4. How do you embed a third party that cannot add headers? *Hint:* COEP credentialless or the credentialless iframe attribute loads it without cookies: credentialless blocked only 1 of 9, but Safari lacks it, so there the page was not isolated and the filter stayed at 800 ms. *Follow-up:* What stops working without cookies?
5. Why do popup sign-in flows break under COOP same-origin? *Hint:* The popup is cross-origin, so the page and popup land in different browsing context groups and window.opener is null: 2 of 2 flows broke. *Follow-up:* What do you replace them with?
6. How would you roll out isolation on a large site safely? *Hint:* Ship the report-only headers, collect reports per resource, fix owned CDNs first, then enforce on the routes that need shared memory. *Follow-up:* Who owns third-party fixes?
7. What is the difference between CORP and CORS? *Hint:* CORP is a response header that says which sites may embed a no-cors resource; CORS lets a page read a response it requested in CORS mode. *Follow-up:* When does a resource need both?
8. Do isolation fixes that work in Chromium work in every engine? *Hint:* Not here: only Chromium has the credentialless iframe attribute, so the fixes left 1 embed blocked in Firefox and Safari; with the video vendor sending COEP and CORP, 3 of 3 engines were isolated with nothing blocked. *Follow-up:* Would you isolate the whole site or only the editor route?

## Red flags

- Enabling COEP without COOP and expecting `SharedArrayBuffer`
- Turning on isolation site-wide for one feature
- Enforcing COEP without a report-only period
- Popup integrations that rely on `window.opener` on an isolated page
- Assuming `credentialless` behaves the same in every browser

## Challenges

1. **`evaluateHeaders`**: read COOP and COEP from a header map the way a browser does: case-insensitive names, parameters after a semicolon, unknown values treated as `unsafe-none`, report-only headers ignored, and whether the page is isolated.
2. **`planIsolation`**: compare `require-corp` and `credentialless` for a list of resources, pick the mode with fewer problems (preferring `require-corp` on a tie), and list each remaining problem with the change that fixes it.

```bash
npx vitest run --config vitest.challenges.config.ts 77-cross-origin-isolation
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-17/77-cross-origin-isolation).

## Go further

- [Chapter 36](../../part-10/36-iframe-isolation/) (iframe isolation): the frame boundary that COEP and credentialless iframes extend
- [Chapter 27](../../part-06/27-web-workers/) (web workers): the workers that shared memory lets you coordinate
- [Chapter 72](../72-cors-and-preflight/) (CORS and preflight): the CORS headers that CORS-mode subresources still need
- [MDN: `performance.now()`](https://developer.mozilla.org/en-US/docs/Web/API/Performance/now): how timer precision depends on isolation
