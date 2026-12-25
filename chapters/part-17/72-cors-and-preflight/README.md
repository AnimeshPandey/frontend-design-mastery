# 72 · CORS and Preflight

> Level: L4 · Part 17 · Builds on: 06, 23

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/72-cors-and-preflight/). Bug cases on this topic: [Why Your OPTIONS Request Matters](https://frontendcasebook.com/cors-preflight-cost/).
<!-- casebook:end -->

## The problem

A single-page app on `https://app.example.com` calls its API on `https://api.example.com` with a bearer token. Every call carries an `Authorization` header, so the browser sends an `OPTIONS` preflight before it unless a cached one covers it: 1,000 calls in a session become 1,839 requests and 67.1 s of added waiting at an 80 ms round trip. Someone "fixes" a CORS error in staging by echoing back whatever `Origin` arrives, with credentials allowed, and now any site the user visits can read whatever the user's cookies unlock on the API: 6 of 6 attacker origins in the demo get through. Then a CDN caches a response that names one origin in `Access-Control-Allow-Origin`, and the app and the admin console start failing at random: 4,178 of 9,833 cache hits are blocked.

## How it works

![Diagram: SPA origin, then preflight cache, then API origin allowlist](diagram.svg)

`isSimple` applies the core of the fetch standard's rule: a `GET`, `HEAD` or `POST` with only safelisted headers and a form or plain-text content type goes straight out; anything else (an `Authorization` header, a JSON body, `PATCH`) is preflighted. `makeSession` generates 1,000 authenticated calls over 30 minutes, most of them to `/api/items/{id}`. `countRequests` keeps the browser's preflight cache, which is keyed by URL and lasts `Access-Control-Max-Age` seconds (5 s when the header is missing, 7,200 s at most in Chromium). With no max-age, 839 calls need a preflight; with 7,200 s, one preflight per distinct URL is left, 150; through a same-origin proxy, 0.

`credentialedReads` runs four origin checks against two real origins and six attacker origins, including a look-alike domain, a suffix trick, a plain-HTTP origin and `null` from a sandboxed frame. Reflecting the header allows all 6, a suffix check 2, an unanchored regular expression 4, and an exact allowlist 0. `sharedCache` puts a shared cache in front of `/api/config`: keyed by URL alone, it serves each origin's `Access-Control-Allow-Origin` to the other and the browser blocks 4,178 hits; keyed with `Vary: Origin`, 0, for 160 fewer hits.

## The code

- [`isSimple`, `makeSession`, `countRequests`](cors-and-preflight.ts): which calls are preflighted and what the preflight cache saves
- [`LEGIT`, `ATTACKER`, `POLICIES`, `credentialedReads`](cors-and-preflight.ts): origin checks against real and attacker origins
- [`sharedCache`](cors-and-preflight.ts): a shared cache with and without `Vary: Origin`

## Run it

```bash
npx tsx chapters/part-17/72-cors-and-preflight/demo.ts
npx vitest run 72-cors-and-preflight
```

<!-- demo-output:start -->
```text
MODEL: an SPA on https://app.example.com makes 1000 authenticated API calls in a 30-minute session
[1/3] Requests on the wire: every call sends Authorization, so cross-origin calls are preflighted
setup                                                  preflights  requests  requests per call  added wait at 80 ms RTT
-----------------------------------------------------  ----------  --------  -----------------  -----------------------
cross-origin, no Access-Control-Max-Age (5 s default)  839         1839      1.84               67.1 s
cross-origin, Access-Control-Max-Age: 7200             150         1150      1.15               12.0 s
same origin through a /api proxy                       0           1000      1.00               0.0 s
[2/3] Which origins get credentialed reads (Access-Control-Allow-Credentials: true)
origin check                     attacker origins allowed (of 6)  real origins allowed (of 2)
-------------------------------  -------------------------------  ---------------------------
reflect any Origin               6                                2
suffix: endsWith("example.com")  2                                2
unanchored regex /example\.com/  4                                2
exact allowlist                  0                                2
[3/3] A shared cache in front of GET /api/config (60-request TTL), 70% of requests from app, 30% from admin
cache key        cache hits  hits the browser blocks (wrong Allow-Origin)
---------------  ----------  --------------------------------------------
no Vary: Origin  9833        4178
Vary: Origin     9673        0

RESULT: 1000 calls cost 1839 requests with no max-age, 1150 with max-age 7200 (one preflight per URL) and 1000 through a same-origin proxy.
        reflecting Origin lets 6 of 6 attacker origins read with credentials, an exact allowlist 0; without Vary: Origin 4178 of 9833 cache hits are blocked, with it 0.
```
<!-- demo-output:end -->

## Trade-offs

Serving the API from the app's own origin (a `/api` path routed by the CDN or a backend-for-frontend) removes CORS and preflights entirely, at the cost of routing every API call through that layer. Cross-origin, a long `Access-Control-Max-Age` helps only as far as URLs repeat, because the cache is per URL: an API with ids in the path still pays at least one preflight per resource. Moving the token into a cookie makes simple `GET` requests skip the preflight, but brings cookie and CSRF rules with it (chapter 23). CORS only controls whether a page can read a response and send a preflighted request; it is not access control for the API, which still has to authenticate every request, and a request that does not need a preflight still reaches the server.

**Model limits:** calls are independent and uniform over the session, the preflight cache is keyed by URL only (browsers also key by credentials mode and cap the number of entries: Chromium keeps 32 per top-level site since version 157), origins are compared as strings, and the shared cache ignores freshness headers other than its own time to live.

## How it's done in production

- [Fetch standard: the CORS protocol](https://fetch.spec.whatwg.org/#http-cors-protocol) and [the CORS-preflight cache](https://fetch.spec.whatwg.org/#cors-preflight-cache): the headers and credentials rules, and how browsers cache preflights
- [MDN: Cross-Origin Resource Sharing](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS) and [`Access-Control-Max-Age`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Access-Control-Max-Age): headers, simple requests and the browser caps on max-age
- [MDN: CORS-safelisted request headers](https://developer.mozilla.org/en-US/docs/Glossary/CORS-safelisted_request_header): which headers keep a request simple
- [PortSwigger Web Security Academy: CORS](https://portswigger.net/web-security/cors): origin reflection, `null` origin and parsing mistakes as real vulnerabilities
- [MDN: `Vary`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Vary): how shared caches key responses on request headers
- [RFC 6454: The Web Origin Concept](https://www.rfc-editor.org/rfc/rfc6454.html): what an origin is and how it is serialized

## Interview angle

1. Why does a GET request to your own API send an OPTIONS request first? *Hint:* It is cross-origin and carries a non-safelisted header such as Authorization, so the browser asks permission first: 839 preflights for 1,000 calls with no max-age. *Follow-up:* How do you remove them entirely?
2. How does `Access-Control-Max-Age` reduce preflights, and where does it stop helping? *Hint:* The browser caches the preflight per URL for that long, capped at 7,200 s in Chromium, so it still pays at least one per distinct URL: 150 in the demo. *Follow-up:* How would you change the API so URLs repeat more?
3. What is wrong with echoing back the request's Origin header? *Hint:* With credentials allowed, any site the user visits can read cookie-authenticated responses: 6 of 6 attacker origins got through. *Follow-up:* Which origins must the allowlist reject that a quick check misses?
4. How would you write an origin check for preview deployments on many subdomains? *Hint:* Parse the origin and match scheme, port and a host suffix at a dot boundary, never a substring or an unanchored regex. *Follow-up:* Should `null` ever be allowed?
5. Why does a CDN break CORS for some users but not others? *Hint:* Without `Vary: Origin`, a cached response carries the first requester's Allow-Origin and other origins are blocked: 4,178 of 9,833 hits. *Follow-up:* What does Vary cost the cache?
6. Does CORS protect your API from attackers? *Hint:* No: it controls which pages can read responses in a browser, while scripts, servers and simple requests still reach the API. *Follow-up:* What protects state-changing endpoints from cross-site requests?
7. When would you put the API on the same origin as the app? *Hint:* When preflights and CORS configuration cost more than routing all calls through a proxy or backend-for-frontend, which gives 0 preflights. *Follow-up:* What changes for cookies and caching?
8. How do you debug a CORS error that only appears in production? *Hint:* Compare the preflight and response headers per origin, check cached responses and Vary, and check whether credentials mode changed. *Follow-up:* Why can't the page read the error details?

## Red flags

- Reflecting any Origin with `Access-Control-Allow-Credentials: true`
- Origin checks with `endsWith`, `includes` or an unanchored regular expression
- Allowing the `null` origin
- Setting a per-origin `Access-Control-Allow-Origin` behind a shared cache without `Vary: Origin`
- Treating CORS as authorization for the API

## Challenges

1. **`createOriginMatcher`**: an origin allowlist with exact entries and `https://*.example.com` wildcards that checks scheme, port and the host boundary, and returns the origin to echo or `null`.
2. **`createVaryCache`**: a shared cache that stores one response per combination of the request headers named in `Vary`, matches header names case-insensitively, and never serves a `Vary: *` response.

```bash
npx vitest run --config vitest.challenges.config.ts 72-cors-and-preflight
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-17/72-cors-and-preflight).

## Go further

- [Chapter 06](../../part-02/06-http-cache-headers/) (HTTP cache headers): freshness and shared caches, which `Vary` builds on
- [Chapter 23](../../part-05/23-tokens-and-storage/) (tokens and storage): cookies against bearer tokens, and the CSRF rules cookies bring
- [Chapter 47](../../part-13/47-api-styles-and-bff/) (API styles and BFF): the backend-for-frontend pattern
- [OWASP: testing CORS](https://wstg.owasp.org/latest/15-Client-side/07-Cross_Origin_Resource_Sharing/): a checklist for reviewing a CORS configuration
