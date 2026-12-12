# Interview 22 · Design sign-in and session handling across SPA and SSR

> 45-minute frontend system design mock. Level: L5. Chapters: 23, 26, 72, 73, 75.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Identity provider, rendering modes, domains, sign-in methods, session length, compliance |
| Estimate | 5 | Sign-ins per day, API calls per session, token lifetimes, refresh traffic |
| API and client model | 5 | Sign-in, callback, session, refresh and sign-out endpoints; what the page can see |
| Component tree | 10 | Edge and BFF, session store, auth provider in the app, route guards, SSR session read |
| Deep dives | 15 | Where tokens live, PKCE and state, passkeys, CORS, SSR and hydration, sign-out |
| Wrap | 5 | Failure modes, security review items, metrics |

## Clarifying questions

1. Who issues identities? → An OpenID Connect provider the company runs; enterprise customers also sign in through their own SAML or OIDC providers.
2. Which parts of the product are server-rendered? → The marketing pages and the product catalogue are server-rendered; the account area and the editor are a single-page app.
3. Where do the app and the APIs live? → The app on `app.example.com`, APIs on `api.example.com`, the identity provider on `id.example.com`.
4. Which sign-in methods? → Passwords today; the goal is passkeys as the default within a year, with passwords as fallback.
5. How long should a session last? → Up to 30 days with activity; 12 hours of inactivity signs the user out; admins get 8 hours absolute.
6. Are there mobile apps? → Yes, they use the same identity provider with their own clients.
7. Is there sensitive data? → Payment methods and personal data; changing them requires a recent sign-in.
8. What must sign-out do? → End the session on every tab immediately and, from account settings, on every device.
9. Are there third-party scripts on authenticated pages? → Analytics and a support chat widget.

## Client-cost estimate

- **Sign-ins:** 400,000 a day, peaking at about 25 a second on Monday mornings.
- **API calls:** a busy editor session makes about 1,000 calls in 30 minutes; with a bearer token cross-origin, preflights nearly double the request count.
- **Token lifetimes:** access tokens 10 minutes, refresh tokens rotated on every use with a 30-day absolute lifetime, so about 6 refreshes an hour per active session.
- **Session reads:** every server-rendered page reads the session once, about 3,000 reads a second at peak, so the session lookup must be a cache hit.
- **Sign-out fan-out:** a user has 2-3 tabs open on average; all must react within a second.

## API and client model

- `GET /auth/login?returnTo=…` on the app's origin starts the authorization code flow with PKCE, `state` and `nonce`, stored server-side against a short-lived cookie.
- `GET /auth/callback?code=…&state=…` checks `state`, redeems the code with the verifier, validates the ID token, creates the session and sets an `HttpOnly`, `Secure`, `SameSite=Lax` session cookie.
- `GET /auth/session` returns the signed-in user's profile and session expiry for the client; it never returns tokens.
- `POST /auth/logout` ends the session at the BFF and the identity provider; `POST /auth/logout-all` revokes every session and refresh token family for the user.
- `POST /webauthn/options` and `POST /webauthn/verify` register and use passkeys, with single-use challenges bound to the session.
- Client state: the user profile, session expiry and a sign-in status; no access or refresh token is ever visible to page JavaScript.

## Component tree

```text
Edge (routes /auth/* and /api/* on app.example.com to the BFF)
  BFF: OIDC client, token store, session store, API proxy that attaches access tokens
Server render (catalogue, marketing)
  reads the session cookie, renders the signed-in header, embeds the profile for hydration
SPA (account, editor)
  AuthProvider (fetches /auth/session, exposes status and user, schedules nothing)
    RouteGuard (redirects to /auth/login?returnTo=… on 401)
    SessionChannel (BroadcastChannel: sign-out and sign-in events across tabs)
    StepUp (asks for a passkey before sensitive changes)
```

## Deep dives

- [73 OAuth, OIDC and PKCE for SPAs](../chapters/part-17/73-oauth-oidc-pkce-for-spas/): without PKCE 97 of 97 intercepted codes were redeemed and with it 0, a forged callback was accepted 98 of 98 times with neither check, and after an XSS incident tokens in localStorage gave the attacker 720.0 h against 0.0 h behind a backend-for-frontend, so the BFF runs the code flow with PKCE, state and nonce and the browser only ever holds an `HttpOnly` session cookie.
- [72 CORS and preflight](../chapters/part-17/72-cors-and-preflight/): 1000 calls cost 1839 requests cross-origin with no preflight cache and 1000 through a same-origin proxy, and reflecting Origin let 6 of 6 attacker origins read with credentials, so APIs are proxied under `/api` on the app's origin and the remaining cross-origin APIs use an exact allowlist.
- [75 WebAuthn and passkeys](../chapters/part-17/75-webauthn-and-passkeys/): of 1180 users who reached a look-alike page, 727 lost their account with a password, 661 with a one-time code and 0 with a passkey, and single-use 5-minute challenges accepted 0 of 200 replays, so passkeys become the default sign-in and step-up method, with challenges stored per session.
- [26 SSR and hydration](../chapters/part-06/26-ssr-hydration/): a non-deterministic render input gave 1 hydration mismatch and stable inputs gave 0, so the server reads the session once, embeds the profile it rendered with, and the client hydrates from that instead of fetching the session again before first paint.
- [23 tokens and storage](../chapters/part-05/23-tokens-and-storage/): script can read tokens in `localStorage` but not `HttpOnly` cookies, so CSRF protection moves to the cookie: `SameSite=Lax`, an origin check on state-changing requests, and no state changes on `GET`.

## Accessibility and security

The sign-in page works with password managers (`autocomplete="username webauthn"` for passkey autofill), keeps focus on the first error, and never times out a form silently: the session expiry warning is announced and can be extended from the keyboard. Session cookies are `HttpOnly`, `Secure` and `SameSite=Lax`, and are rotated on sign-in and privilege change. A strict Content Security Policy and Trusted Types limit what an injected script can do, and the chat widget runs in a sandboxed iframe on authenticated pages. The `returnTo` parameter only accepts same-origin paths, so the sign-in flow cannot be used as an open redirect.

## Wrap

Run OAuth in a backend-for-frontend on the app's origin, give the browser only an `HttpOnly` session cookie, and proxy APIs through the same origin. Make passkeys the default and the step-up factor, with single-use challenges. Server-render with the session read once and embedded for hydration, and broadcast sign-out across tabs. Watch sign-in success rate by method, passkey adoption, refresh-token reuse detections, session lookup latency, 401 rate after deploys and open-redirect attempts.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Uses the authorization code flow with PKCE and state, and explains why tokens do not belong in `localStorage`.
- **Senior:** Handles 401s with a redirect that returns the user to where they were, and syncs sign-out across tabs.
- **Senior:** Reads the session on the server for rendered pages and hydrates without a second session fetch.
- **Staff:** Designs the backend-for-frontend: session store, token storage, refresh rotation, same-origin API proxy and CSRF defences for the cookie.
- **Staff:** Plans the passkey rollout: registration after password sign-in, autofill, step-up for sensitive actions and a recovery path that is not weaker than the passkey.
- **Staff:** Defines session lifetimes, idle timeouts and sign-out everywhere, with revocation that reaches the identity provider.
- **Principal:** Sets one identity architecture for web, mobile and enterprise single sign-on, and decides what is built in-house against bought.
- **Principal:** Weighs the BFF's operational cost (an extra service in every request path) against the risk it removes, and names when a token-in-browser design is acceptable.
- **Principal:** Defines the security review and incident process for identity: who can change session policy, how a leaked signing key is rotated, and how a breach is contained.

## Red flags

- Access or refresh tokens in `localStorage`
- The implicit flow, or the code flow without PKCE
- A callback that does not check `state`
- An open redirect through `returnTo`
- Cookie sessions with no CSRF defence
- Account recovery by emailed link for passkey users

## Follow-ups

1. How do you keep the editor working when the access token expires in the middle of a save?
2. How would enterprise single sign-on change the sign-in page?
3. How do you sign a user out of every device within a minute?
4. How do server-rendered pages behave when the session store is down?
5. What changes if the API must be called directly from the browser on another domain?
6. How do you migrate existing users from tokens in `localStorage` to the BFF without signing everyone out?
