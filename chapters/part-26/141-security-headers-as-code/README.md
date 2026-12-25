# 141 · Security Headers as Code

> Level: L6 · Part 26 · Builds on: 24, 128, 132

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/141-security-headers-as-code/). Bug cases on this topic: [frame-ancestors and Clickjacking](https://frontendcasebook.com/clickjacking-frame-ancestors/).
<!-- casebook:end -->

## The problem

Part 25 asked for a Content Security Policy (CSP) with `frame-ancestors`, `X-Content-Type-Options` and COOP, and OWASP's Secure Headers Project adds HSTS, CORP, `Referrer-Policy` and `Permissions-Policy` to the list. In many products those headers live in three places at once: CDN rules, server configuration and a few route handlers. Each layer covers some kinds of response and misses others, and every change risks dropping one.

In the demo, a product with 400 routes and 300 changes a year, with headers written by hand in each layer, spends 37417 route-days with a missing or weakened header and has 108 routes with a gap when the yearly audit comes round. Headers are configuration that changes with the code, so this chapter treats them like code: one policy, compiled into every layer, tested before it ships, scanned after it ships, and tightened in stages.

## How it works

![Diagram: one policy, then compiled per layer, then checked in CI and production](diagram.svg)

`routes` builds 400 routes, mostly HTML and API, with some static files and error or redirect responses, and spreads 300 changes over the year. `coverage` asks where the headers come from. Writing them by hand in each layer left 37417 route-days with a gap and 108 routes open at the audit. One shared server middleware cut that to 10785 and 32; the gaps that remained were mostly static files served by the CDN and error pages raised before the middleware runs. One typed policy compiled into both CDN and server config covered every response type and left 773 and 4, from the occasional bad policy edit. Adding a daily scan that compares live responses with the policy closed each of those the next day: 4 route-days.

`checks` follows 60 header mistakes made in a year. Review by eye let 41 reach production, live for 6974 days in total. A typed policy with a linter catches directive typos, which browsers skip with only a console warning, and `'unsafe-inline'` added to fix a bug: 27 shipped. A CI test that fetches every response type of the built app catches headers missing on error pages and redirects: 15 shipped. The last 15 are invisible before deploy: a CDN that caches a page and serves the same CSP nonce to everyone, and a proxy that strips or overwrites a header. A production scan that fetches each page twice through the CDN finds them the next day, so they were live for 15 days in total instead of 2677.

`rollout` tightens 250 HTML pages to a strict, nonce-based CSP. Some pages still load a legitimate script the new policy would block. Enforcing everywhere at once broke 320 page views before fixes landed. Two days of report-only first broke 6, missing rarely used flows. Fourteen days broke 0 but produced 156605 reports to triage, most of them noise from browser extensions (chapter 137). Filtering that noise and enforcing each page after 7 quiet days broke 1, left 5241 reports, and finished on day 14.

## The code

- [`routes`, `SOURCES`, `coverage`](security-headers-as-code.ts): header gaps by where the headers are defined
- [`mistakes`, `CHECKS`, `checks`](security-headers-as-code.ts): which checks catch which header mistakes, and when
- [`pages`, `ROLLOUTS`, `rollout`](security-headers-as-code.ts): broken views, reports and days for a staged CSP rollout

## Run it

```bash
npx tsx chapters/part-26/141-security-headers-as-code/demo.ts
npx vitest run 141-security-headers-as-code
```

<!-- demo-output:start -->
```text
MODEL: one product with 400 routes behind a CDN, eight required security headers, and 300 changes a year
[1/3] Where the headers are defined: route-days with a missing or weakened header over a year
where headers come from                                       route-days with a gap  routes with a gap at the yearly audit
------------------------------------------------------------  ---------------------  -------------------------------------
hand-written in CDN rules, server config and handlers         37417                  108
one shared server middleware                                  10785                  32
one typed policy compiled into CDN and server config          773                    4
plus a daily scan of production responses against the policy  4                      0
[2/3] 60 header mistakes made in a year: which checks catch them
checks                                                               mistakes that reached production  days live in total
-------------------------------------------------------------------  --------------------------------  ------------------
review by eye                                                        41                                6974
a typed policy with a linter                                         27                                4899
plus a CI test that fetches every response type                      15                                2677
plus a production scan that fetches each page twice through the CDN  15                                15
[3/3] Rolling out a strict, nonce-based CSP on 250 HTML pages
rollout                                                                    page views broken  reports to triage  days until every page enforces
-------------------------------------------------------------------------  -----------------  -----------------  ------------------------------
enforce on every page at once                                              320                0                  0
report-only for 2 days, then enforce everywhere                            6                  22372              2
report-only for 14 days, then enforce everywhere                           0                  156605             14
report-only, filter extension noise, enforce each page after 7 quiet days  1                  5241               14

RESULT: hand-written headers left 37417 route-days with a gap and 108 routes open at the audit; shared middleware 10785 and 32, mostly static files and error pages; one compiled policy 773 and 4; a daily production scan 4
        review by eye let 41 of 60 mistakes reach production for 6974 days; a typed policy with a linter 27 for 4899; a CI test of every response type 15 for 2677; a production scan 15 for 15 days, catching cached nonces and stripped headers the next day
        enforcing at once broke 320 page views; 2 days of report-only 6; 14 days 0 but left 156605 reports to triage; filtering extension noise and enforcing each page after 7 quiet days broke 1 with 5241 reports, finishing on day 14
```
<!-- demo-output:end -->

## Trade-offs

A compiled policy needs a build step for CDN configuration, which some CDNs make awkward, and one owner for a file every team wants to edit. The payoff is that a change to the policy is a reviewed diff with a test, not a click in a dashboard. Keep per-route exceptions in the same policy, named and dated, instead of in handlers.

CSP nonces must be unpredictable and new for every response, so pages served from a cache need hashes instead, as web.dev's strict CSP guide says. A CI test on the built app cannot see what the CDN does with caching and headers, so the production scan is not optional. Multiple CSP headers are all enforced, and each extra one can only tighten the policy, so a second layer that adds its own CSP can break pages but never loosens them. HSTS preload is hard to undo, since a removal takes months to reach users: it requires a max-age of at least a year, `includeSubDomains` and `preload`, and covers internal subdomains too. The preload site itself recommends HSTS but not preloading, so if you preload, make it the last step of a rollout.

Report-only mode costs nothing in breakage but produces reports that need filtering, and a team that never filters them never enforces. Send reports with `report-to`, Baseline since Firefox 149 shipped it in March 2026, and keep `report-uri` too for older browsers, since browsers that support `report-to` ignore `report-uri`.

**Model limits:** coverage probabilities per layer and route type, break rates per change, mistake mix, review catch rate, traffic and violation rates are assumptions; one gap per route at a time; a seen violation is always fixed in 3 days; extension noise is a flat 3% of page views, cut to 5% of that by filtering.

## How it's done in production

- [MDN: Content-Security-Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy): directives, and multiple policies, where extra policies can only further restrict
- [MDN: Content-Security-Policy-Report-Only](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy-Report-Only): testing a policy without blocking, with `report-to` preferred over the deprecated `report-uri`
- [MDN: the nonce attribute](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Global_attributes/nonce): at least 128 bits from a secure random generator, new on every page load
- [web.dev: mitigate cross-site scripting with a strict CSP](https://web.dev/articles/strict-csp): nonce-based policies for server-rendered pages, hash-based for cached or static ones, and an optional report-only stage before enforcing
- [HSTS preload list](https://hstspreload.org/): the max-age, `includeSubDomains` and `preload` requirements, HSTS on redirects, and the reach into internal subdomains
- [OWASP Secure Headers Project: best practices](https://secure-headers-project.owasp.org/best-practices/#configuration-proposal): recommended headers and values
- [W3C Content Security Policy Level 3](https://www.w3.org/TR/CSP3/): the specification both challenges simplify

## Interview angle

1. Why do security headers drift? *Hint:* They live in CDN rules, server config and handlers, each missing some response types; hand-written headers gave 37417 route-days with a gap. *Follow-up:* Which response types are most often missed?
2. Why is a shared middleware not enough? *Hint:* Static files from the CDN and error pages raised before it runs never pass through it; it still left 10785 route-days and 32 routes. *Follow-up:* How would you cover them?
3. What does "headers as code" mean in practice? *Hint:* One typed policy compiled into every layer, linted and tested in CI, then scanned in production: 773 route-days, then 4 with the scan. *Follow-up:* Where do per-route exceptions live?
4. Which header mistakes can no pre-deploy test catch? *Hint:* A CDN caching one CSP nonce for everyone and a proxy stripping a header; a production scan that fetches twice found them the next day, 15 days live instead of 2677. *Follow-up:* How would the scan detect a reused nonce?
5. How would you roll out a strict CSP on a large site? *Hint:* Report-only, filter extension noise, then enforce page by page after quiet days: 1 broken page view and 5241 reports, against 320 broken when enforcing at once. *Follow-up:* What makes report-only rollouts stall?
6. A CDN adds its own CSP header on top of yours. What happens? *Hint:* Both are enforced and the second can only tighten, so pages can break; it never loosens your policy. *Follow-up:* How do you stop a layer from adding headers on its own?
7. When should a site use CSP hashes instead of nonces? *Hint:* When the HTML is cached or static, because a nonce must be new on every response. *Follow-up:* What does that mean for a single-page app on a CDN?
8. Why is HSTS preload the last step? *Hint:* It needs a max-age of at least a year, `includeSubDomains` and `preload`, covers internal subdomains, and is slow to undo. *Follow-up:* What would you check before submitting the domain?

## Red flags

- Security headers configured in a CDN dashboard by hand
- Headers set only by middleware that error pages and static files never pass through
- A CSP nonce in a cached page
- CSP report endpoints nobody reads, or reports full of extension noise
- `'unsafe-inline'` added to fix a bug, with no test to catch it
- HSTS preload submitted before every subdomain serves HTTPS

## Challenges

1. **`compileCsp`**: turn a policy object into a header: `default-src` first and the rest alphabetically, keywords, nonces and hashes quoted whether or not they came quoted, repeated sources dropped, a directive with no sources written alone, an error naming any directive not in the known list, and an error when `'none'` is combined with another source.
2. **`allows`**: given several CSP headers, decide whether a source is allowed for a directive: every header must allow it; a missing `-src` directive falls back to `default-src`, and a header with neither allows it; `'self'` matches the page's own origin, `*` any http or https URL, a scheme source such as `https:` any URL with that scheme, and anything else only itself.

```bash
npx vitest run --config vitest.challenges.config.ts 141-security-headers-as-code
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-26/141-security-headers-as-code).

## Go further

- [Chapter 24](../../part-05/24-csp-and-trusted-types/) (CSP and Trusted Types): the policy this chapter compiles and deploys
- [Chapter 49](../../part-14/49-deployment-skew-and-versioning/) (deployment skew and versioning): old and new headers live at the same time during a deploy
- [Chapter 50](../../part-14/50-feature-flags-and-rollouts/) (feature flags and rollouts): the same staged rollout, applied to a policy
- [Chapter 128](../../part-25/128-xs-leaks-and-side-channels/) (XS-Leaks and side channels): the isolation headers that close those leaks
- [Chapter 132](../../part-25/132-hosting-untrusted-content/) (hosting untrusted content): headers for the origin that serves user files
