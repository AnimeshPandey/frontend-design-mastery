# 23 · Tokens & Storage

> Level: L3 · Part 5 · Builds on: 22

> XSS reads localStorage tokens; httpOnly cookies are invisible to JS.

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/23-tokens-and-storage/). Bug cases on this topic: [Prompt Injection Meets XSS](https://frontendcasebook.com/prompt-injection-xss/), [Rendering Model Markdown Safely in React](https://frontendcasebook.com/markdown-render-sanitize/), [SameSite Cookies and CSRF](https://frontendcasebook.com/csrf-cookie-samesite/), [innerHTML and the XSS Trap](https://frontendcasebook.com/xss-innerhtml-trap/).
<!-- casebook:end -->

## The problem

Bearer tokens in `localStorage` are trivial to exfiltrate under XSS. **httpOnly** cookies cannot be read via `document.cookie`, so the same XSS does not steal the session through the JS API (CSRF becomes the complementary threat).

## How it works

![Diagram: token, then httpOnly, then XSS fail](diagram.svg)

- Model `localStorage` + cookie jar.
- `documentCookie()` omits httpOnly cookies.
- `xssExfiltrate` shows what page JS can steal.

The page's JavaScript can read `localStorage` and `document.cookie`, but the cookie jar hides entries flagged httpOnly from the second. The exfiltration helper returns exactly what an injected script could send to an attacker.

Storage choice limits theft by injected script. It does nothing against malware on the device, which copies cookie files, `HttpOnly` ones included, and replays them from another machine; a stolen session skips two-factor sign-in because the attacker never signs in. [Chapter 131](../../part-25/131-session-theft-and-device-bound-sessions/) covers the answers: a backend for frontend, short sessions bound to a device key, and step-up checks. Two cookie details matter here as well. The `__Host-` prefix makes the browser reject the cookie unless it is `Secure`, has `Path=/` and no `Domain`, so a sibling subdomain cannot set or overwrite it. `SameSite=Lax` still sends the cookie on top-level `GET` navigations from other sites, so a `GET` that changes state stays open to CSRF.

The third comparison weighs four session designs against two kinds of theft. `incidents` draws 10,000 thefts, each at a random point in the credential's life and noticed about 12 h later on average, when a revocable session is cut off. When injected script copied everything it could read, a JWT in localStorage stayed usable for 12 h on average, since nothing can revoke it; a 15-minute token kept in memory gave 0.1 h; HttpOnly cookies gave none, because script cannot read them (it can still act in the open tab). When malware copied the browser profile from disk, storage stopped mattering: the 30-day refresh or session cookie gave 11.9 h, cut off only by detection, and the localStorage JWT 12 h. Only a short session helped: the 8 h BFF session gave 3.2 h, at the price of signing in every working day, 22 times a month against once.

## The code

- [`createBrowserStorage`](tokens-and-storage.ts)
- [`httpOnlyBlocksJsAccess`](tokens-and-storage.ts)

## Run it

```bash
npx tsx chapters/part-05/23-tokens-and-storage/demo.ts
npx vitest run 23-tokens-and-storage
```

<!-- demo-output:start -->
```text
SIMULATION: XSS tries to steal session credentials
[1/3] localStorage token vs httpOnly cookie
store                      XSS can read?  detail
-------------------------  -------------  -------------------
localStorage access_token  true           100%
httpOnly session cookie    false          blocked by httpOnly
[2/3] What changed
  Page JS can read localStorage — XSS exfils the bearer token.
  httpOnly cookies are invisible to document.cookie in the model.
[3/3] Four session designs: sign-ins a month against 10,000 thefts of each kind
session design                                                         sign-ins a month  attacker hours after XSS copies what script can read  attacker hours after malware copies the profile
---------------------------------------------------------------------  ----------------  ----------------------------------------------------  -----------------------------------------------
JWT in localStorage, valid 24 h, no revocation                         22                12                                                    12
15-minute token in memory, 30-day refresh token in an HttpOnly cookie  1                 0.1                                                   11.9
HttpOnly session cookie, 30 days, revocable on the server              1                 0                                                     11.9
BFF session in a __Host- cookie, 8 h, revocable                        22                0                                                     3.2

RESULT: localStorage stolen=true; httpOnly stolen=false; document.cookie blocked=true.
        XSS reads localStorage tokens; cannot read httpOnly cookies via the JS API.
        after an XSS copy, a localStorage JWT gave 12 h, an in-memory token 0.1 h, HttpOnly cookies 0; after malware copied the profile, the 30-day cookie gave 11.9 h and the 8 h BFF session 3.2 h, at 22 sign-ins a month against 1.
```
<!-- demo-output:end -->

## Trade-offs

| | localStorage JWT | httpOnly cookie |
|---|---|---|
| XSS | Token stolen | Not readable via JS |
| CSRF | Usually N/A for bearer | Must mitigate |
| Mobile/WebView | Easy | Cookie rules vary |

HttpOnly cookies trade XSS theft for a CSRF obligation, which SameSite and tokens address. Neither option rescues an app that has XSS, because injected script can still act as the user, so storage choice is a damage limit and not a fix.

Storage decides what injected script can copy; lifetime and revocation decide how long a copied credential lasts. A short session buys safety with sign-ins, which is why the stronger answers bind the session to the device instead ([chapter 131](../../part-25/131-session-theft-and-device-bound-sessions/)).

**Model limits:** localStorage and a cookie jar with one httpOnly flag; it omits SameSite, path and domain scoping, CSRF, and what an XSS can still do while the tab is open. The session comparison assumes theft at a uniformly random point in each credential's life, detection after an exponential delay averaging 12 h, and 22 working days a month.

## How it's done in production

- OWASP [Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html): cookie attributes and rotation
- MDN [Using HTTP cookies](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies): `Secure`, `HttpOnly` and `SameSite` in practice
- IETF [RFC 6265bis draft](https://datatracker.ietf.org/doc/html/draft-ietf-httpbis-rfc6265bis): the update that replaces RFC 6265, approved and awaiting publication, including `SameSite` and prefixes
- OWASP [CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html): double-submit and header checks

## Interview angle

1. Where do you store session tokens, and why? *Hint:* In a Secure, HttpOnly, SameSite cookie: injected script read the localStorage token in the demo and could not read the HttpOnly one. *Follow-up:* What changes in a mobile WebView?
2. Why do localStorage tokens fail under XSS? *Hint:* Script copies them, and with no revocation a stolen 24 h JWT stayed usable for 12 h on average. *Follow-up:* Would a shorter lifetime change the answer?
3. Does keeping the access token in memory help? *Hint:* A 15-minute in-memory token gave an attacker 0.1 h after an XSS copy, but injected script can still read it while the tab is open. *Follow-up:* Where does the refresh token live, and why?
4. What protects against malware that copies the browser profile? *Hint:* Not storage: the 30-day cookie still gave 11.9 h until detection, and only the 8 h session cut it to 3.2 h, at 22 sign-ins a month. *Follow-up:* How do device-bound sessions change this?
5. How do SameSite Lax, Strict and None differ? *Hint:* Strict never sends the cookie cross-site, Lax sends it on top-level GET navigations, and None also sends it cross-site where third-party cookies are allowed, but requires Secure. *Follow-up:* Why does a state-changing GET stay open to CSRF under Lax?
6. How do you defend a cookie session against CSRF? *Hint:* SameSite plus an anti-CSRF token or a custom header check, and verify the Origin (challenge 2 compares double-submit with SameSite). *Follow-up:* Why is a CORS policy not a CSRF defence?
7. How should refresh token rotation behave? *Hint:* Issue a new refresh token on each use and invalidate the old one; reuse of an old one means theft, so revoke the active one too (challenge 1 builds both). *Follow-up:* What does the user see when reuse is detected?
8. What must be cleared on logout? *Hint:* The server session, cookies, local and session storage, caches and in-memory tokens, plus a server-side revoke. *Follow-up:* How do you log out other devices?

## Red flags

- JWT in localStorage on XSS-prone apps
- Missing Secure/SameSite
- No CSRF plan for cookies
- Refresh tokens never rotated

## Challenges

1. **`createRefreshRotator`**: rotate refresh tokens, reject the previous one, and revoke the family when an old one is replayed.
2. **`createCsrfGuard`**: compare double-submit tokens against cross-site requests.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-05/23-tokens-and-storage).

## Go further

- [Chapter 22](../22-xss-safe-html/) XSS
- [Chapter 28](../../part-06/28-realtime-transport/) WS auth
- [Chapter 131](../../part-25/131-session-theft-and-device-bound-sessions/) (session theft and device-bound sessions): when the attacker has the cookie file
