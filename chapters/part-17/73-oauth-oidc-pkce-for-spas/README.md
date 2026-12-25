# 73 · OAuth, OIDC and PKCE for SPAs

> Level: L5 · Part 17 · Builds on: 23, 28

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/73-oauth-oidc-pkce-for-spas/). Bug cases on this topic: [SPA OAuth: PKCE, Silent Refresh, and Tab Sync](https://frontendcasebook.com/oauth-pkce-spa-session/), [PKCE for SPA OAuth](https://frontendcasebook.com/oauth-pkce-spa/), [Secrets in the Client Bundle (Never)](https://frontendcasebook.com/secrets-in-client-bundle/).
<!-- casebook:end -->

## The problem

A single-page app signs users in with OAuth's authorization code flow. It is a public client: anything shipped to the browser is readable, so it has no client secret. If a code is intercepted on its way back (a code left in browser history or a server log, or leaked in a `Referer` header), the attacker can redeem it: 97 of 97 intercepted codes in the demo. If the app does not tie the callback to the sign-in it started, an attacker can send a user a callback carrying the attacker's own code and sign them into the attacker's account, where anything they enter is visible to the attacker: 98 of 98. And once the tokens are in `localStorage`, one cross-site scripting bug hands over a refresh token that works for 30 days.

## How it works

![Diagram: SPA, then authorization server, then BFF token store](diagram.svg)

`createAuthServer` issues single-use codes, each optionally bound to a PKCE challenge, the `s256` hash of a random `code_verifier` the app keeps. `signIns` runs 10,000 sign-ins in which 1% of codes are intercepted and 1% of users receive a forged callback, for four clients. An intercepted code needs the verifier, which never left the app, so with PKCE 0 are redeemed. A forged callback fails if the app checks that the returned `state` matches the one it sent, and also fails with PKCE alone, because the app redeems the attacker's code with its own verifier, which does not match. That is why current guidance lets PKCE stand in for `state` when the server is known to enforce it; checking both costs nothing.

`xssAftermath` asks what an injected script can take away in 1,000 incidents. Tokens in `localStorage` with a 30-day refresh token give the attacker 720.0 h. In memory with refresh token rotation, the script can still steal the current refresh token, but the next refresh by the real tab reuses an already-rotated token, the server revokes the whole family, and access ends within a token lifetime: 0.7 h on average, bounded by a 24-hour absolute limit when the tab is already closed. Behind a backend-for-frontend, the tokens stay on the server and the page holds only an `HttpOnly` session cookie, so 0 refresh tokens leave and access ends when the script does.

**A script that signs in for itself.** `silentSignIn` replays the same 1,000 incidents with a smarter script. It ignores the app's tokens, opens a hidden iframe on the app's origin and runs its own silent authorization code flow: the user's live session at the identity provider issues a code with no prompt, and the script redeems it for a new, independent set of tokens ([RFC 10017 §5.1.3](https://datatracker.ietf.org/doc/html/rfc10017#section-5.1.3)). PKCE and `state` do not help, because the script builds the request itself and holds the verifier. Rotation never sees a reuse either, since the app never touches the new family: in memory with rotation, access after the script is gone rose from 0.7 h to 24.0 h, the family's absolute limit. Binding tokens with DPoP to a key the script cannot export (a WebCrypto key generated with [`extractable: false`](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/generateKey)) made copied tokens worthless, 0.0 h, but the script binds its new tokens to a key pair of its own and still kept 24.0 h ([RFC 9449 §11.4](https://datatracker.ietf.org/doc/html/rfc9449#section-11.4)). A token-mediating backend and a backend-for-frontend are confidential clients: the script can get a code but cannot redeem it without the client's credentials, so 0 of 1,000 sign-ins gave it tokens. The token-mediating backend still hands access tokens to the page, which left 0.1 h; the backend-for-frontend left 0.0 h.

## The code

- [`s256`, `randomString`, `createAuthServer`](oauth-oidc-pkce-for-spas.ts): PKCE challenges and single-use codes
- [`signIns`](oauth-oidc-pkce-for-spas.ts): code interception and forged callbacks against four clients
- [`xssAftermath`](oauth-oidc-pkce-for-spas.ts): what a script can take, by where the tokens live
- [`SILENT_SIGN_IN`, `silentSignIn`](oauth-oidc-pkce-for-spas.ts): a script that runs its own silent sign-in, against five clients

## Run it

```bash
npx tsx chapters/part-17/73-oauth-oidc-pkce-for-spas/demo.ts
npx vitest run 73-oauth-oidc-pkce-for-spas
```

<!-- demo-output:start -->
```text
MODEL: 10000 sign-ins with the authorization code flow; 1% of codes are intercepted, 1% of users are sent a forged callback
[1/3] What the attacker gets, by what the single-page app checks
client          codes intercepted  redeemed by the attacker  forged callbacks  victims signed in as the attacker
--------------  -----------------  ------------------------  ----------------  ---------------------------------
neither         97                 97                        98                98
state only      97                 97                        98                0
PKCE only       97                 0                         98                0
PKCE and state  97                 0                         98                0
[2/3] 1000 cross-site scripting incidents: where the tokens live decides what leaves the page
where tokens live                              incidents that exfiltrate a refresh token  attacker access after the script is gone (mean)
---------------------------------------------  -----------------------------------------  -----------------------------------------------
localStorage, refresh token lasts 30 days      1000                                       720.0 h
memory, rotating refresh token, 24 h limit     1000                                       0.7 h
backend-for-frontend, HttpOnly session cookie  0                                          0.0 h
[3/3] The same 1000 incidents, but the script also runs its own silent sign-in in a hidden iframe
where tokens live                                    silent sign-ins that give the script its own tokens  attacker access, copying only (mean)  attacker access, with its own sign-in (mean)
---------------------------------------------------  ---------------------------------------------------  ------------------------------------  --------------------------------------------
localStorage, refresh token lasts 30 days            1000                                                 720.0 h                               720.0 h
memory, rotating refresh token, 24 h limit           1000                                                 0.7 h                                 24.0 h
memory, rotating, DPoP key the script cannot export  1000                                                 0.0 h                                 24.0 h
token-mediating backend, access token in the page    0                                                    0.1 h                                 0.1 h
backend-for-frontend, HttpOnly session cookie        0                                                    0.0 h                                 0.0 h

RESULT: intercepted codes redeemed by the attacker: 97 of 97 without PKCE, 0 with it; forged callbacks accepted: 98 of 98 with neither check, 0 with state, 0 with PKCE, 0 with both.
        after an XSS incident the attacker keeps access for 720.0 h with tokens in localStorage, 0.7 h with rotating refresh tokens, 0.0 h behind a backend-for-frontend.
        a script that signs in for itself keeps 24.0 h with rotating refresh tokens (0.7 h copying only) and 24.0 h with DPoP (0.0 h), against 0.1 h behind a token-mediating backend and 0.0 h behind a backend-for-frontend.
```
<!-- demo-output:end -->

## Trade-offs

PKCE and `state` cost one hash and one comparison, so every client uses both. The real choice is where tokens live. Tokens in page JavaScript keep the architecture simple (the SPA calls APIs directly, chapter 72) but any XSS can read and send them away, and `localStorage` keeps them readable across reloads and tabs. Rotation with reuse detection and short lifetimes cap the damage of a one-off theft but need a server that tracks token families. A backend-for-frontend keeps tokens off the page and makes the browser side a cookie session (chapter 23), at the cost of running a server in the request path, CSRF defences for the cookie and same-site deployment. None of these stops an injected script from acting as the user while it runs; preventing XSS (chapters 22, 24) is still the first defence.

A script that signs in for itself makes storage beside the point: what matters is whether code in the page can redeem an authorization code at all. In a browser-only client it can, and rotation, short access tokens and DPoP all leave it a fresh family, so the refresh token's absolute lifetime is what bounds the damage, and shortening it means more sign-ins for real users. A confidential backend, token-mediating or full BFF, removes the attack, which is the strongest case for one in front of an SPA that holds valuable data. Without one, preventing XSS is the whole defence.

**Model limits:** interception and forged callbacks are independent per sign-in, the attacker always wins a race to redeem an intercepted code, the injected script runs once and steals immediately, and refresh timing is uniform. Real deployments also need ID token validation (issuer, audience, expiry, `nonce`), exact redirect URI matching and sender-constrained tokens where available. The silent sign-in comparison assumes every incident finds a live session at an identity provider that allows silent flows in a frame, that DPoP nonces stop the script pre-signing proofs for later use, and that the script takes the token-mediating backend's current access token rather than waiting for a fresh one.

## How it's done in production

- [RFC 7636: PKCE](https://datatracker.ietf.org/doc/html/rfc7636): the code verifier and S256 challenge, with a worked example
- [RFC 9700: Best Current Practice for OAuth 2.0 Security](https://datatracker.ietf.org/doc/html/rfc9700): PKCE for every client (required for public ones), CSRF protection, refresh token rotation and no implicit flow
- [RFC 10017: OAuth 2.0 for Browser-Based Applications](https://datatracker.ietf.org/doc/html/rfc10017): the backend-for-frontend, token-mediating backend and browser-only patterns compared, and the silent sign-in no browser-only defence stops
- [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html): ID tokens, `nonce` and how the client validates them
- [Auth0: refresh token rotation](https://auth0.com/docs/secure/tokens/refresh-tokens/refresh-token-rotation): reuse detection that revokes the token family
- [RFC 9449: DPoP](https://datatracker.ietf.org/doc/html/rfc9449): binding tokens to a key the client holds, so a stolen token alone is not enough

## Interview angle

1. Why does a single-page app need PKCE? *Hint:* It cannot keep a client secret, so a stolen code would be redeemable; PKCE binds the code to a verifier the app sends only to the token endpoint: 0 of 97 intercepted codes redeemed. *Follow-up:* Why S256 rather than plain?
2. What does the `state` parameter protect against? *Hint:* A forged callback carrying the attacker's code, which would sign the victim into the attacker's account: 98 of 98 accepted with neither check, 0 with it. *Follow-up:* When can PKCE stand in for state?
3. Where should an SPA keep its tokens? *Hint:* Not in localStorage: an XSS keeps the refresh token for 720.0 h; in memory with rotation 0.7 h; behind a backend-for-frontend none leave the page. *Follow-up:* What does the BFF cost you?
4. How does refresh token rotation detect theft? *Hint:* Each refresh returns a new token and invalidates the old one; a second use of an old token means two parties hold it, so the server revokes the whole family. *Follow-up:* What happens if the real user's tab is closed?
5. What does OpenID Connect add on top of OAuth? *Hint:* An ID token that tells the client who signed in, validated for issuer, audience, expiry and nonce, plus discovery and standard claims. *Follow-up:* Why not send the ID token to your API?
6. Why was the implicit flow abandoned? *Hint:* It returned tokens in the URL fragment, where browser history and any script on the page could see them, with no standard way to bind them to the client. *Follow-up:* What replaced it?
7. Does refresh token rotation still protect an SPA when the injected script runs its own silent sign-in? *Hint:* No: the hidden-iframe flow starts a new token family the app never reuses, so access rose from 0.7 h to 24.0 h, the family's absolute limit. *Follow-up:* Which setting is then the only bound on the damage?
8. Why does a confidential backend stop a silent sign-in when DPoP does not? *Hint:* DPoP cut copied tokens to 0.0 h, but the script binds its new tokens to its own key, 24.0 h; a code is useless without client credentials, so a token-mediating backend left 0.1 h and a BFF 0.0 h. *Follow-up:* What can the script still do through the BFF while it runs?

## Red flags

- Authorization code flow in a public client without PKCE
- No `state` or `nonce` check on the callback
- Access and refresh tokens in `localStorage`
- Long-lived refresh tokens without rotation or an absolute lifetime
- Sending the ID token to APIs as an access token
- Redirect URIs matched by prefix or wildcard

## Challenges

1. **`verifyPkce`**: the authorization server's check: accept only S256, reject verifiers outside 43-128 unreserved characters, and compare the base64url SHA-256 of the verifier with the stored challenge.
2. **`createRefreshStore`**: refresh token rotation: every refresh returns a new token, reusing an old one revokes the whole family, and a family ends at its absolute lifetime.

```bash
npx vitest run --config vitest.challenges.config.ts 73-oauth-oidc-pkce-for-spas
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-17/73-oauth-oidc-pkce-for-spas).

## Go further

- [Chapter 23](../../part-05/23-tokens-and-storage/) (tokens and storage): cookies, storage and what an injected script can read
- [Chapter 72](../72-cors-and-preflight/) (CORS and preflight): calling APIs from the SPA directly or through a same-origin backend
- [Chapter 22](../../part-05/22-xss-safe-html/) (XSS-safe HTML): preventing the injected script that every token choice above assumes
- [OAuth.net: PKCE](https://oauth.net/2/pkce/): a short overview with tools and further reading
- [Okta: authorization code with PKCE](https://developer.okta.com/docs/guides/implement-grant-type/authcodepkce/main/): the flow step by step for a browser app
