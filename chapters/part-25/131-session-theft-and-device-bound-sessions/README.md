# 131 · Session Theft and Device-Bound Sessions

> Level: L6 · Part 25 · Builds on: 23, 73, 75, 120

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/131-session-theft-and-device-bound-sessions/).
<!-- casebook:end -->

## The problem

A finance team signs in to a business app with passkeys, so phishing for passwords stopped working. Then one employee runs a cracked PDF tool that carries infostealer malware. It copies every cookie and every `localStorage` entry from the browser profile and uploads them. A day later the session cookie is replayed from a proxy in the employee's own city, and the attacker exports the customer list. Multi-factor sign-in never ran, because the attacker continued a session that had already passed it.

Google's Chromium team named this directly when it announced device-bound sessions in April 2024: cookie theft happens after login, so it bypasses two-factor authentication, and stolen cookies keep working after the malware is removed. XSS is the other route to the same prize, from inside the page. A frontend architect decides where the session credential lives, how long it is worth stealing, whether it can leave the device at all, and how the server notices a replay.

## How it works

![Diagram: infostealer or XSS, then stolen credential, then replay](diagram.svg)

**Where the credential lives.** `storage` follows 10,000 compromised users. XSS victims keep the page open for 30 minutes on average after the script fires; half of infostealer victims are discovered and have their sessions revoked after about a week, and the rest never are.

- **Access and refresh tokens in `localStorage`**: 720.0 attacker hours per XSS victim (the 30-day refresh token leaves with the script) and 445.1 per infostealer victim.
- **Tokens in memory, renewed through the identity provider's session cookie**: 1.5 hours for XSS, which can only mint tokens while the page is open, and still 445.1 for infostealers, which steal the identity provider's cookie instead.
- **A backend for frontend (BFF) with an HttpOnly 30-day session cookie**: 0.5 hours for XSS. The browser holds no tokens, so script can only ride the session while the page is open; RFC 10017 (OAuth 2.0 for Browser-Based Applications, a Best Current Practice since August 2026) lists the BFF as its most secure architecture for this reason. Infostealers still get 445.1, because an HttpOnly cookie is still a file on disk.
- **A BFF with a 12-hour absolute session**: 5.9 hours per infostealer victim, at 20 sign-ins per person per month. An idle timeout would not help: the attacker keeps the stolen session busy.
- **A BFF with a device-bound session (DBSC) where supported**: 180.0. With Device Bound Session Credentials, the browser creates a key pair at sign-in and keeps the private key in hardware such as a TPM when available. The session cookie is short-lived (10 minutes in Chrome's example), and refreshing it needs a signature from that key, so a copied cookie dies within minutes. DBSC shipped in Chrome on Windows in early 2026, after origin trials from Chrome 135, and works only where the browser and device support it; in this model that is 60% of users, and the rest keep the full exposure.

**Noticing a replay.** `detect` compares four server-side checks with none over 100,000 sessions a day, 200 of them replayed by attackers through proxies near the victim.

- **Sign out on any IP change**: 192 stolen sessions cut off and 24,963 legitimate sessions signed out, because phones and laptops often change IP as they move between networks.
- **Sign out on a country or user agent change**: 73 caught, 1,217 people signed out. Attackers can copy the user agent and pick nearby proxies.
- **Passkey step-up on a network (ASN), country or user agent change**: 164 caught, 172 people signed out (those who could not complete the step-up) and 9,095 prompts. An attacker holding only a cookie cannot answer a passkey challenge.
- **Plus a failed device-bound refresh ends the session**: 183 caught. A refresh that cannot be signed is the clearest signal available, where DBSC is supported.

**Tokens that must stay in the browser.** Some apps cannot have a BFF, such as a static app calling a third party's API. `refresh` follows 10,000 refresh tokens stolen by XSS and used at once from the attacker's server, while the page refreshes every 10 minutes.

- **A 30-day refresh token, no rotation**: 720.0 hours each.
- **Rotation with reuse detection, token kept in storage**: 5.8 hours on average. The page's next refresh presents a token the attacker already used, and the server revokes the whole family. If the page closed first, that happens on the next visit; 854 tokens still worked for over a day.
- **Rotation with reuse detection, token in memory only**: 201.1 hours and 2,791 over a day. A reloaded page has no token, signs in again, and starts a new family, so the attacker's family is never challenged. RFC 9700 requires refresh tokens for public clients to be rotated or sender-constrained; rotation alone needs a client that keeps the old family alive.
- **DPoP-bound with a non-extractable key, no server nonce**: 0.67 hours. RFC 9449 binds tokens to a key, and a non-extractable WebCrypto key cannot be exported by script; but script can pre-generate proofs with future `iat` values, which RFC 9449 warns about.
- **DPoP-bound with server-provided nonces**: 0.50 hours, which is exactly the time the page stays open. Nonces the server chooses make pre-generated proofs useless.

## The code

- [`victims`, `STORAGE`, `access`, `storage`](session-theft-and-device-bound-sessions.ts): where the session credential lives
- [`sessions`, `DETECT`, `detect`](session-theft-and-device-bound-sessions.ts): server-side checks for replayed sessions
- [`REFRESH`, `stolenRefresh`, `refresh`](session-theft-and-device-bound-sessions.ts): protecting refresh tokens kept in the browser

## Run it

```bash
npx tsx chapters/part-25/131-session-theft-and-device-bound-sessions/demo.ts
npx vitest run 131-session-theft-and-device-bound-sessions
```

<!-- demo-output:start -->
```text
MODEL: a business app whose users are hit by XSS in the page or by infostealer malware on their laptops
[1/3] 10,000 compromised users: where the session credential lives
where the credential lives                                                attacker hours per XSS victim  attacker hours per infostealer victim  sign-ins per person per month
------------------------------------------------------------------------  -----------------------------  -------------------------------------  -----------------------------
access and refresh tokens in localStorage                                 720.0                          445.1                                  1
tokens in memory, renewed through the identity provider's session cookie  1.5                            445.1                                  1
a backend for frontend (BFF) with an HttpOnly 30-day session cookie       0.5                            445.1                                  1
a BFF with a 12-hour absolute session                                     0.5                            5.9                                    20
a BFF with a device-bound session (DBSC) where supported                  0.5                            180.0                                  1
[2/3] 100,000 sessions a day, 200 of them replayed by attackers
server-side check                                           stolen sessions cut off  legitimate sessions signed out  legitimate step-up prompts
----------------------------------------------------------  -----------------------  ------------------------------  --------------------------
no checks                                                   0                        0                               0
sign out on any IP change                                   192                      24963                           0
sign out on a country or user agent change                  73                       1217                            0
passkey step-up on a network, country or user agent change  164                      172                             9095
plus a failed device-bound refresh ends the session         183                      172                             9095
[3/3] 10,000 refresh tokens stolen by XSS from apps that must keep tokens in the browser
refresh token protection                                attacker hours per stolen token  stolen tokens working over a day
------------------------------------------------------  -------------------------------  --------------------------------
a 30-day refresh token, no rotation                     720.0                            10000
rotation with reuse detection, token kept in storage    5.8                              854
rotation with reuse detection, token in memory only     201.1                            2791
DPoP-bound with a non-extractable key, no server nonce  0.7                              0
DPoP-bound with server-provided nonces                  0.5                              0

RESULT: tokens in localStorage gave each XSS victim's attacker 720.0 hours and each infostealer victim's 445.1; a BFF cut XSS to 0.5 hours of riding the open page but left infostealers 445.1; a 12-hour session cut that to 5.9 at 20 sign-ins a month; device-bound sessions cut it to 180.0 with one sign-in
        signing out on any IP change cut off 192 of 200 stolen sessions and signed out 24963 people; country or user agent changes caught 73 and signed out 1217; a passkey step-up on network changes caught 164 with 172 signed out and 9095 prompts; adding failed device-bound refreshes caught 183
        a stolen 30-day refresh token worked 720.0 hours; rotation with the token kept in storage cut that to 5.8, but keeping it only in memory left 2791 tokens working over a day, because a reloaded page starts a new token family and never trips reuse detection; DPoP binding cut it to 0.67, and server nonces to 0.50
```
<!-- demo-output:end -->

## Trade-offs

A BFF moves tokens off the browser but adds a server on every request path and makes the session cookie the prize; it does nothing against malware on the device. Short absolute sessions cut replay time at the cost of many sign-ins, which can push people toward "remember me" options that undo them. Device-bound sessions protect the users whose browsers and devices support them and need a refresh endpoint and key registration on the server; malware still running on the device can use the session while it is there, which the DBSC draft states as a non-goal. Step-up checks catch replays without signing everyone out, but each prompt costs attention and a lost passkey becomes a lockout. Refresh token rotation is cheap and easy to get subtly wrong; DPoP needs key management in the client and, for full protection, a `jti` replay cache and nonces on the server.

**Model limits:** XSS victims' remaining time on the page is exponential with a 30-minute mean; half of infostealer victims are revoked after an exponential week; DBSC covers 60% of users; people sign in 20 times a month with 12-hour sessions; network, country and user agent changes happen at fixed rates; 2% of people fail a step-up; attackers use a stolen refresh token at once; the next visit after the page closes is 20 hours away on average.

## How it's done in production

- [Chromium blog: fighting cookie theft using device bound sessions](https://blog.google/chromium/fighting-cookie-theft-using-device/): why cookie theft bypasses multi-factor sign-in
- [Chrome: Device Bound Session Credentials](https://developer.chrome.com/docs/web-platform/device-bound-session-credentials), [the origin trial](https://developer.chrome.com/blog/dbsc-origin-trial) and [the W3C draft](https://w3c.github.io/webappsec-dbsc/): registration, short-lived cookies, signed refresh, and what it does not protect against
- [RFC 10017: OAuth 2.0 for Browser-Based Applications](https://www.rfc-editor.org/rfc/rfc10017.html): the BFF pattern and why malicious JavaScript has the same privileges as the app
- [RFC 9449: DPoP](https://www.rfc-editor.org/rfc/rfc9449.html): proofs, `ath`, `jti`, binding refresh tokens for public clients, server nonces and pre-generated proofs
- [RFC 9700: OAuth 2.0 Security Best Current Practice](https://www.rfc-editor.org/rfc/rfc9700.html): refresh tokens for public clients must be sender-constrained or rotated
- [MDN: Clear-Site-Data](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Clear-Site-Data): clearing cookies and storage at sign-out

## Interview angle

1. Users sign in with passkeys. How can an attacker still get into their accounts? *Hint:* Steal the session after sign-in, with infostealer malware or XSS; multi-factor sign-in never runs again. *Follow-up:* Which credential would you most want to protect?
2. Why move tokens out of the browser into a BFF? *Hint:* XSS can then only ride the open page: 0.5 hours against 720.0 with tokens in `localStorage`. *Follow-up:* What does a BFF not protect against?
3. How do device-bound sessions stop cookie replay? *Hint:* A 10-minute cookie that can only be refreshed with a signature from a key held in hardware such as a TPM; infostealer exposure fell from 445.1 to 180.0 hours with 60% support. *Follow-up:* What happens on browsers without support?
4. Would you sign users out when their IP changes? *Hint:* It caught 192 of 200 replays and signed out 24,963 people; a passkey step-up on network changes caught 164 with 172 signed out. *Follow-up:* Which signals would you add?
5. Why can refresh token rotation fail in a single-page app? *Hint:* A reloaded page that signs in again starts a new family, so the stolen one is never reused: 2,791 tokens worked over a day. *Follow-up:* How would you fix it without a BFF?
6. What does DPoP add for a browser client, and why do server nonces matter? *Hint:* A non-extractable key keeps the token on the page; nonces stop script from pre-generating proofs for later. *Follow-up:* What does the server need to store?
7. Should sessions have idle or absolute timeouts? *Hint:* Idle timeouts do not stop replay, because the attacker keeps the session busy; 12-hour absolute sessions cut exposure to 5.9 hours at 20 sign-ins a month. *Follow-up:* Where would you use each?
8. What should sign-out do in the browser? *Hint:* Revoke the session on the server and send `Clear-Site-Data` for cookies and storage. *Follow-up:* What about other open tabs?

## Red flags

- Refresh tokens in `localStorage`
- "We use MFA, so session theft is covered"
- Sign-out that only deletes the cookie in the browser
- Signing people out on every IP change
- Refresh token rotation without checking how the client restarts
- DPoP without server nonces for long-lived tokens
- 30-day sessions with no step-up for exports and admin actions

## Challenges

1. **`checkDpopProof`**: given a decoded proof `{ header, payload }` (signature already verified) and a request context `{ method, url, now, accessToken, nonce, seen, algs, skew }`, return `{ ok: true }` or `{ ok: false, error }` for the first failing check, in this order: `"typ"` unless the type is `dpop+jwt`; `"alg"` unless the algorithm is in `algs` and is not `none`; `"jwk"` if the key is missing or contains a private part `d`; `"htm"` if the method differs; `"htu"` if the URL differs, ignoring query, fragment and host case; `"iat"` if more than `skew` seconds from `now`; `"nonce"` if the server set a nonce and the proof's differs; `"ath"` if an access token is presented and the proof's `ath` is not the base64url SHA-256 of it; `"replay"` if `seen` has the `jti`. On success add the `jti` to `seen`.
2. **`createRefreshStore`**: given `{ lifetimeMs }`, return `{ start, refresh, revoke }`. `start(family, now)` returns `"<family>.0"` and throws if the family exists. `refresh(token, now)` returns `{ ok: true, token }` with the next token in the family (`"<family>.1"`, `"<family>.2"` and so on) or `{ ok: false, error }`: `"unknown"`, `"revoked"` if the family was revoked, `"expired"` once `lifetimeMs` has passed since the family started, and `"reused"` for a token already used, which also revokes the family. `revoke(family)` revokes it.

```bash
npx vitest run --config vitest.challenges.config.ts 131-session-theft-and-device-bound-sessions
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-25/131-session-theft-and-device-bound-sessions).

## Go further

- [Chapter 23](../../part-05/23-tokens-and-storage/) (tokens and storage): the storage options and their basic risks
- [Chapter 73](../../part-17/73-oauth-oidc-pkce-for-spas/) (OAuth, OIDC and PKCE for SPAs): the flows that issue these tokens
- [Chapter 75](../../part-17/75-webauthn-and-passkeys/) (WebAuthn and passkeys): the step-up that a cookie thief cannot pass
- [Chapter 120](../../part-24/120-sso-scim-and-deprovisioning/) (SSO, SCIM and deprovisioning): revoking sessions everywhere
- [Chapter 135](../135-browser-incident-response/) (browser incident response): what to do when a session-stealing campaign is found
