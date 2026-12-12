# 23 · Tokens & Storage

> Level: L3 · Part 5 · Builds on: 22

> XSS reads localStorage tokens; httpOnly cookies are invisible to JS.

## The problem

Bearer tokens in `localStorage` are trivial to exfiltrate under XSS. **httpOnly** cookies cannot be read via `document.cookie`, so the same XSS does not steal the session through the JS API (CSRF becomes the complementary threat).

## How it works

![Diagram](../assets/23-tokens-and-storage.svg)

- Model `localStorage` + cookie jar.
- `documentCookie()` omits httpOnly cookies.
- `xssExfiltrate` shows what page JS can steal.

The page's JavaScript can read `localStorage` and `document.cookie`, but the cookie jar hides entries flagged httpOnly from the second. The exfiltration helper returns exactly what an injected script could send to an attacker.

Storage choice limits theft by injected script. It does nothing against malware on the device, which copies cookie files, `HttpOnly` ones included, and replays them from another machine; a stolen session skips two-factor sign-in because the attacker never signs in. [Chapter 131](../131-session-theft-and-device-bound-sessions/) covers the answers: a backend for frontend, short sessions bound to a device key, and step-up checks. Two cookie details matter here as well. The `__Host-` prefix makes the browser reject the cookie unless it is `Secure`, has `Path=/` and no `Domain`, so a sibling subdomain cannot set or overwrite it. `SameSite=Lax` still sends the cookie on top-level `GET` navigations from other sites, so a `GET` that changes state stays open to CSRF.

## The code

- [`createBrowserStorage`](tokens-and-storage.ts)
- [`httpOnlyBlocksJsAccess`](tokens-and-storage.ts)

## Run it

```bash
npx tsx 23-tokens-and-storage/demo.ts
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
[3/3] What the numbers mean
  Token placement decides whether XSS becomes full account takeover.

RESULT: localStorage stolen=true; httpOnly stolen=false; document.cookie blocked=true.
        XSS reads localStorage tokens; cannot read httpOnly cookies via the JS API.
```
<!-- demo-output:end -->

## Trade-offs

| | localStorage JWT | httpOnly cookie |
|---|---|---|
| XSS | Token stolen | Not readable via JS |
| CSRF | Usually N/A for bearer | Must mitigate |
| Mobile/WebView | Easy | Cookie rules vary |

HttpOnly cookies trade XSS theft for a CSRF obligation, which SameSite and tokens address. Neither option rescues an app that has XSS, because injected script can still act as the user, so storage choice is a damage limit and not a fix.

**Model limits:** localStorage and a cookie jar with one httpOnly flag; it omits SameSite, path and domain scoping, CSRF, and what an XSS can still do while the tab is open.

## How it's done in production

- OWASP [Session Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html): cookie attributes and rotation
- MDN [Using HTTP cookies](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies): `Secure`, `HttpOnly` and `SameSite` in practice
- IETF [RFC 6265bis draft](https://datatracker.ietf.org/doc/html/draft-ietf-httpbis-rfc6265bis): the current cookie spec, including `SameSite` and prefixes
- OWASP [CSRF Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html): double-submit and header checks

## Interview angle

1. Where do you store session tokens, and why? *Hint:* Prefer a Secure, HttpOnly, SameSite cookie for the session, because page script cannot read it. *Follow-up:* What changes in a mobile WebView?
2. Why do localStorage tokens fail under XSS? *Hint:* Any injected script can read localStorage and send the token away, as the demo shows with stolen true. *Follow-up:* Would a short-lived token change the answer?
3. How do you defend a cookie-based session against CSRF? *Hint:* Combine SameSite cookies with an anti-CSRF token or a custom header check, and verify the Origin. *Follow-up:* Why is a CORS policy not a CSRF defence?
4. How do SameSite Lax, Strict and None differ? *Hint:* Strict never sends cross-site, Lax sends on top-level navigations, and None sends everywhere but requires Secure. *Follow-up:* Which setting is the browser default today?
5. How should refresh token rotation behave for the user? *Hint:* Issue a new refresh token on each use, invalidate the old one and treat reuse as theft, without logging users out on benign retries. *Follow-up:* What does the user see when a stolen token is detected?
6. What are the risks of silent token renewal in an iframe? *Hint:* Third-party cookie blocking breaks it, and the embedded flow widens the attack surface and complicates CSP. *Follow-up:* What replaces iframe renewal?
7. What must be cleared on logout? *Hint:* Server session, cookies, local and session storage, caches and any in-memory tokens, plus a server-side revoke. *Follow-up:* How do you log out other devices?
8. How does cookie authentication interact with a realtime WebSocket? *Hint:* The handshake carries cookies, so check Origin and refresh auth before expiry, because a socket outlives the token. *Follow-up:* How do you re-authenticate without dropping the socket?

## Red flags

- JWT in localStorage on XSS-prone apps
- Missing Secure/SameSite
- No CSRF plan for cookies
- Refresh tokens never rotated

## Challenges

1. **`createRefreshRotator`**: rotate refresh tokens and invalidate the previous one.
2. **`createCsrfGuard`**: compare double-submit tokens against cross-site requests.

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/23-tokens-and-storage).

## Go further

- [Chapter 22](../22-xss-safe-html/) XSS
- [Chapter 28](../28-realtime-transport/) WS auth
- [Chapter 131](../131-session-theft-and-device-bound-sessions/) (session theft and device-bound sessions): when the attacker has the cookie file
