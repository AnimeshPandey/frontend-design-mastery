# ADR 0005: Backend-for-frontend sessions in httpOnly cookies, passkeys first

- **Status:** accepted
- **Date:** 2026-12-11
- **Deciders:** security team, web platform team
- **Consulted:** identity provider owners, support

> Worked example. The numbers come from the chapter demos named in brackets; replace them with your own measurements.

## Context

The SPA keeps access and refresh tokens in localStorage, and any script on the page can read them (chapter 23). After one XSS incident, an attacker keeps access for 720.0 hours with long-lived tokens in localStorage (chapter 73). Sign-in is a password with an optional one-time code. In the chapter 75 phishing model, 727 of 1180 users who reached a look-alike page lost their account with a password, and 661 with a code relayed in real time. The API reflects any Origin with credentials, which let 6 of 6 attacker origins read responses (chapter 72).

## Options considered

| Option | Cost to adopt | Effect on the key metric | Risk | Reversibility |
|--------|---------------|--------------------------|------|---------------|
| Keep current (tokens in localStorage) | none | 720.0 h of attacker access after XSS | high | two-way |
| SPA with authorization code + PKCE, access token in memory, rotating refresh tokens | low | 0.7 h after XSS; intercepted codes redeemed 0 of 97 | medium: tokens still reachable from page scripts | two-way |
| Backend-for-frontend holding tokens, httpOnly SameSite session cookie | medium: a BFF service, CSRF defence | 0.0 h after XSS (chapter 73) | low | two-way |

## Decision

Put a backend-for-frontend in front of the APIs. It runs the authorization code flow with PKCE and state, keeps tokens server-side and gives the browser an httpOnly, Secure, SameSite=Lax session cookie. Offer passkeys as the first sign-in option, with password and code as fallback. Passkeys lost 0 accounts in the phishing model, because the browser refuses the wrong rpId (chapter 75). The API answers only an exact allowlist of origins and sends `Vary: Origin` (chapter 72). We give up a stateless front end: the BFF is now on the critical path.

## Consequences

- An XSS bug can still act as the user while the tab is open, but cannot carry tokens away. CSP stays mandatory (chapter 24).
- The BFF needs high availability and its own SLO (chapter 56).
- Support needs a passkey recovery flow before passkeys become the default.
- Mobile apps keep their own token flow; the BFF serves the web only.

## Fitness function

- An end-to-end test fails if any token appears in localStorage, sessionStorage or a script-readable cookie.
- A CORS test sends 6 attacker origins with credentials and expects 0 readable responses.
- The CSP violation report rate is on a dashboard, with an alert on new script sources (chapter 24).
- Passkey sign-in share and phishing-related account recoveries are reviewed monthly.

## Revisit when

- The identity provider offers a browser-bound session standard that removes the need for the BFF.
- Third-party embedding of the app becomes a requirement. SameSite cookies and partitioning then change the design (chapter 76).
