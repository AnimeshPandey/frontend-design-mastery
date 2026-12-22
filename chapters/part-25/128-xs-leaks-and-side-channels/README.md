# 128 · XS-Leaks and Side Channels

> Level: L6 · Part 25 · Builds on: 77, 72, 36

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/128-xs-leaks-and-side-channels/). Bug cases on this topic: [sideEffects: false and Tree Shaking](https://frontendcasebook.com/tree-shaking-side-effects/).
<!-- casebook:end -->

## The problem

A web mail app has no XSS, a strict CSP and CORS locked down (chapters 22, 24 and 72). A victim opens a link to an attacker's page in another tab. That page adds `<script src="https://mail.example/api/search?q=from:bank code: 4">` and listens for `load` or `error`. The session cookie is `SameSite=None` and Chrome still allows third-party cookies by default, so the request carries it. The search answers 200 when a message matches and 404 when nothing does, and the event tells the attacker which. Searching digit by digit, the attacker reads a six-digit code out of the mailbox in under a second, without ever reading a response.

This family of attacks is called cross-site leaks, or XS-Leaks. The same-origin policy stops another site from reading your responses; it does not stop it from sending requests with your users' cookies and observing side effects: whether a load failed, how many frames a page has, how long a request took, whether it redirected. Each observation answers one yes-or-no question, and enough questions reveal a secret. The defenses are mostly browser opt-ins that a frontend architect has to choose, combine and roll out without breaking the traffic that legitimately comes from other sites.

## How it works

![Diagram](diagram.svg)

**Which defense stops which leak.** `defend` sends 100,000 probes from attacker pages, using five techniques: error events on a script or image tag, timing a no-cors `fetch`, counting frames in an iframe, counting frames in a window the attacker opened with `window.open`, and timing a top-level navigation. It also replays 10,000 legitimate cross-site requests: partners embedding the app, mail clients loading avatars, a payment provider's popup that posts back, and people following links.

- **Session cookie `SameSite=None`, no other checks** (kept because partners embed the app): 899.7 answers leak per 1,000 probes.
- **`SameSite=Lax`**: 258.9. Lax cookies are not sent on cross-site subresource requests or in cross-site iframes, so those probes see a signed-out response. They are still sent on top-level GET navigations, so frame counting in an opened window and navigation timing still work, and 1,561 partner embeds lose their session.
- **Fetch Metadata isolation on every endpoint**: 453.8. Browsers send `Sec-Fetch-Site`, `Sec-Fetch-Mode` and `Sec-Fetch-Dest` with each HTTPS request, and the server rejects cross-site requests that are not navigations. That stops error events and fetch timing, but iframes are navigations, and 3,912 public avatar requests from mail clients break.
- **Isolation with public paths exempt, `frame-ancestors` for partners, COOP `same-origin`**: 64.9, all from navigation timing. `frame-ancestors` lets only listed partners frame the app, so an attacker's iframe gets an error page with no frames to count. COOP gives the app's pages their own browsing context group, so an attacker's `window.open` reference can no longer count its frames. But COOP `same-origin` also cuts the app's own popups off from their opener, and 512 payment popups fail to post back.
- **The same with COOP `same-origin-allow-popups`**: 64.9 and nothing broken. The app's pages are still cut off from a cross-origin opener, while popups the app opens keep their link back unless they send a stricter COOP themselves.
- **Plus a `SameSite=Strict` cookie on data APIs, and pages that render no private data on navigation**: 0.0. A top-level navigation from another site gets the same app shell for everyone, and the shell's same-site API calls carry the strict cookie. Partner embeds use their own partitioned session (chapter 124).

**How fast a leak becomes a stolen secret.** `search` follows 2,000 victims who stay on the attacker's page for 90 s on average, each with a six-digit code in their mailbox. The attacker searches digit by digit, repeats each question for a majority vote, and takes the first yes.

- **Results answer 200 and no results answer 404, read with error events**: 1,956 of 2,000 codes stolen, in a median 0.7 s, because six probes run at once.
- **The same status for both, but one frame per result**: 1,325 stolen in a median 29.7 s by frame counting.
- **The same status, size and frames, so only timing differs**: 28 stolen and 996 wrong guesses. Uniform responses turn an exact channel into a noisy one, which is worth doing, but timing stays.
- **Search needs a same-site request and a POST**: none. Cross-site requests are refused before the search runs.

**Rolling it out.** `rollout` applies the isolation policy to 400 endpoints, 60% of which return user data. Some endpoints get legitimate cross-site traffic, and 30% of those see it only monthly.

- **Enforce on every endpoint at once**: 184 endpoint-days of broken legitimate traffic, from endpoints nobody knew were called cross-site.
- **Report-only for 14 days, then exempt every endpoint that reported cross-site requests**: 20 broken endpoint-days from monthly traffic the window missed, and 26 endpoints with user data left open. Each exemption opened the endpoint to every site, and attackers' probes during the window were reported like any other cross-site request, so their targets became exemptions too.
- **Report-only, then exempt by route inventory**: 2 broken endpoint-days from one mislabelled route, and none left open. Each route's owner marks it public, partner API (allowed for CORS from listed origins only) or private, and reports are used to check the labels rather than to write them.
- **Report-only forever**: all 241 endpoints with user data stay open.

## The code

- [`probes`, `legit`, `DEFENSES`, `blocks`, `breaks`, `defend`](xs-leaks-and-side-channels.ts): which defense stops which technique, and what it breaks
- [`victims`, `SEARCH`, `extract`, `search`](xs-leaks-and-side-channels.ts): how fast a leak becomes a stolen secret
- [`endpoints`, `ROLLOUT`, `rollout`](xs-leaks-and-side-channels.ts): rolling out an isolation policy

## Run it

```bash
npx tsx chapters/part-25/128-xs-leaks-and-side-channels/demo.ts
npx vitest run 128-xs-leaks-and-side-channels
```

<!-- demo-output:start -->
```text
MODEL: a web mail app; attacker pages that victims visit ask yes-or-no questions about their mailbox
[1/3] 100,000 probes from attacker pages and 10,000 legitimate cross-site requests a day
defense                                                                             answers leaked per 1,000 probes  techniques that still work                                                             legitimate requests broken
----------------------------------------------------------------------------------  -------------------------------  -------------------------------------------------------------------------------------  --------------------------
session cookie SameSite=None, no other checks                                       899.7                            error events, fetch timing, iframe frame count, window frame count, navigation timing  0
session cookie SameSite=Lax                                                         258.9                            window frame count, navigation timing                                                  1561
Fetch Metadata isolation on every endpoint                                          453.8                            iframe frame count, window frame count, navigation timing                              3912
isolation with public paths exempt, frame-ancestors for partners, COOP same-origin  64.9                             navigation timing                                                                      512
the same with COOP same-origin-allow-popups                                         64.9                             navigation timing                                                                      0
plus a SameSite=Strict cookie on data APIs and pages that render no private data    0.0                              none                                                                                   0
[2/3] 2,000 victims with a 6-digit code in their mailbox; the attacker searches for it digit by digit
what the search endpoint reveals                                   codes stolen before the victim left  wrong codes  median seconds to finish
-----------------------------------------------------------------  -----------------------------------  -----------  ------------------------
results answer 200 and no results 404, read with error events      1956                                 16           0.7
the same status, but one frame per result, read by frame counting  1325                                 106          29.7
the same status, size and frames, so only timing differs           28                                   996          58.5
search needs a same-site request (Fetch Metadata) and a POST       0                                    0            0.0
[3/3] rolling out the isolation policy across 400 endpoints
rollout                                                                                       endpoint-days of broken legitimate traffic  endpoints with user data left open to probes
--------------------------------------------------------------------------------------------  ------------------------------------------  --------------------------------------------
enforce on every endpoint at once                                                             184                                         0
report-only for 14 days, then exempt every endpoint that reported cross-site requests         20                                          26
report-only, then exempt by route inventory: public routes fully, partner APIs for CORS only  2                                           0
report-only forever                                                                           0                                           241

RESULT: with no checks attacker pages learned 899.7 answers per 1,000 probes; SameSite=Lax cut that to 258.9 but broke 1561 partner embeds; Fetch Metadata isolation on every endpoint left 453.8 and broke 3912 public images; adding frame-ancestors and COOP left 64.9, all from timing navigations, and COOP same-origin broke 512 payment popups that same-origin-allow-popups kept; a strict cookie on data APIs reached 0.0
        a search that answered 404 for no results let attackers steal 1956 of 2,000 codes in a median 0.7 s; one frame per result still let them steal 1325; uniform responses left only timing, which stole 28 and guessed 996 wrong; refusing cross-site search stole none
        enforcing at once broke 184 endpoint-days of legitimate traffic; exempting whatever report-only saw broke 20 but left 26 endpoints with user data open to every site, attackers' targets included; exempting by route inventory broke 2 and left none; never enforcing left all 241
```
<!-- demo-output:end -->

## Trade-offs

`SameSite=Lax` is the cheapest single defense and the default for cookies without the attribute in Chrome, but it breaks every embed that needs a session and leaves top-level navigations open. Fetch Metadata isolation is a few lines of server middleware, but it needs a maintained list of public routes and partner origins, and browsers without the headers must be allowed through. `frame-ancestors` and COOP cost little to send, but COOP changes how popups for payments, OAuth and document previews work, so test every flow that opens a window. A strict data cookie means pages must not render private data on a cross-site navigation, which is a real constraint for server-rendered apps. Uniform responses (same status, size, frames and redirects whatever the result) take discipline in every endpoint and still leave timing. Partitioned HTTP caches in browsers have removed most cross-site cache probing, but not from the app's own subdomains.

**Model limits:** each probe asks one question and uses one technique; success rates per technique are fixed; every attacker page sends the same mix of techniques; victims' time on the page is exponential with a 90 s mean; the secret is a six-digit code found by prefix search; a monthly endpoint is seen in 14 days with probability 14/30; route inventory mislabels 5% of routes; browsers all send Fetch Metadata headers, and all send `SameSite=None` cookies cross-site as Chrome does by default (Safari blocks third-party cookies and Firefox partitions them).

## How it's done in production

- [XS-Leaks Wiki](https://xsleaks.dev/): the catalog of attacks such as [frame counting](https://xsleaks.dev/docs/attacks/frame-counting/), [error events](https://xsleaks.dev/docs/attacks/error-events/), [XS-Search](https://xsleaks.dev/docs/attacks/xs-search/) and [cache probing](https://xsleaks.dev/docs/attacks/cache-probing/), each with a section on its defenses
- [web.dev: Fetch Metadata](https://web.dev/articles/fetch-metadata) and [XS-Leaks Wiki: Fetch Metadata](https://xsleaks.dev/docs/defenses/opt-in/fetch-metadata/): the resource isolation policy, and why it complements SameSite cookies rather than replacing them
- [XS-Leaks Wiki: framing isolation](https://xsleaks.dev/docs/defenses/isolation-policies/framing-isolation/) and [MDN: frame-ancestors](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/frame-ancestors): who may frame a page
- [MDN: Cross-Origin-Opener-Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cross-Origin-Opener-Policy) and [XS-Leaks Wiki: COOP](https://xsleaks.dev/docs/defenses/opt-in/coop/): `same-origin`, `same-origin-allow-popups` and `noopener-allow-popups`
- [MDN: Set-Cookie](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie): `SameSite` values and when each cookie is sent
- [Chrome: HTTP cache partitioning](https://developer.chrome.com/blog/http-cache-partitioning): the cache keyed by top-level site and frame site since Chrome 86
- [W3C: Post-Spectre Web Development](https://www.w3.org/TR/post-spectre-webdev/): the header set for resources that must not leak

## Interview angle

1. CORS is locked down and there is no XSS. How can another site still learn something about a signed-in user? *Hint:* It sends requests with their cookies and observes side effects: load or error events, frame counts, timing, redirects; 899.7 answers per 1,000 probes with no defenses. *Follow-up:* Why does the same-origin policy not stop this?
2. What does `SameSite=Lax` stop, and what does it miss? *Hint:* Cross-site subresources and iframes; it still sends cookies on top-level GET navigations, so windows leak (258.9 per 1,000). *Follow-up:* Why might you keep a `SameSite=None` cookie anyway?
3. Write a Fetch Metadata resource isolation policy. *Hint:* Allow no headers, same-origin, same-site and none; allow GET navigations except object and embed; allow listed public paths and CORS origins; reject the rest. *Follow-up:* Why are iframes not covered?
4. Which COOP value would you set on an app that opens a payment popup? *Hint:* `same-origin-allow-popups`: same protection against attackers' windows, and none of the 512 broken popups. *Follow-up:* When would `noopener-allow-popups` fit better?
5. How would you make a search endpoint safe against XS-Search? *Hint:* Refuse cross-site requests and require POST; uniform responses alone still let timing steal 28 codes of 2,000. *Follow-up:* Which response differences would you look for in a review?
6. How would you roll out Fetch Metadata checks across hundreds of endpoints? *Hint:* Report-only, but exempt by a route inventory owned by each team; exempting whatever reports showed left 26 private endpoints open. *Follow-up:* What do you do about browsers that do not send the headers?
7. Does HTTP cache partitioning end cache-probing attacks? *Hint:* Mostly across sites; the cache key is the top-level site and frame site, so the app's own subdomains still share it. *Follow-up:* Where would you put user-uploaded content?
8. What would you put in a security review checklist for XS-Leaks? *Hint:* SameSite on every cookie, an isolation policy, `frame-ancestors`, COOP, uniform responses on endpoints that answer questions about private data. *Follow-up:* How would you test it in CI?

## Red flags

- Search or lookup endpoints that answer 404 for "not found" to cross-site requests
- A session cookie with `SameSite=None` and no other check
- Exempting routes from an isolation policy because they appeared in reports
- COOP `same-origin` shipped without testing payment and sign-in popups
- Pages that show private data in their frame count or redirects on a cross-site navigation
- User uploads served from a subdomain of the app

## Challenges

1. **`isolationPolicy`**: given a request `{ site, method, mode, dest, path, origin }` (`site` is the `Sec-Fetch-Site` value, absent in older browsers) and a policy `{ publicPaths, corsOrigins, framePaths }`, return `{ allow, reason }`. Allow with `"no metadata"` when `site` is absent, `"same site"` when it is not `cross-site`, `"public path"` when the path (query ignored) equals a public path or is under it, `"cors allowlist"` for `cors` mode from a listed origin, `"embeddable path"` for a GET navigation into an `iframe` or `frame` under a frame path, and `"navigation"` for other GET navigations unless the destination is `object` or `embed`. Reject everything else with `"cross-site"`.
2. **`leakChannels`**: given the responses an endpoint gives for different hidden states `{ status, frames, redirected, framable }`, return the channels an attacker can tell apart, in this order: `"error events"` if some status is 2xx and another is not, `"frame counting"` if frame counts differ, `"redirects"` if some responses redirect and others do not, and `"framing"` if some can be framed cross-site and others cannot.

```bash
npx vitest run --config vitest.challenges.config.ts 128-xs-leaks-and-side-channels
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-25/128-xs-leaks-and-side-channels).

## Go further

- [Chapter 72](../../part-17/72-cors-and-preflight/) (CORS and preflight): what CORS protects, and what it does not
- [Chapter 77](../../part-17/77-cross-origin-isolation/) (cross-origin isolation): COOP and COEP for powerful features
- [Chapter 36](../../part-10/36-iframe-isolation/) (iframe isolation): framing in the other direction
- [Chapter 124](../../part-24/124-embeddable-widgets/) (embeddable widgets): partitioned sessions for embeds
- [Chapter 129](../129-dom-xss-gadgets-and-sanitizers/) (DOM XSS gadgets and sanitizers): when the attacker can run code instead of asking questions
