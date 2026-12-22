# ADR 0013: Sessions live behind a backend for frontend, bound to the device where browsers allow it, with step-up instead of sign-outs

- **Status:** accepted
- **Date:** 2026-12-12
- **Deciders:** web platform team, identity platform team
- **Consulted:** security, fraud operations, customer support, accessibility lead

> Worked example. The numbers come from the chapter demos named in brackets; replace them with your own measurements.

## Context

Our single-page app keeps an access token and a 30-day refresh token in `localStorage` and calls the API directly. Multi-factor sign-in stopped password phishing, and account takeovers moved to stolen sessions: infostealer malware copies cookies and storage from customers' browsers, and one XSS bug last year read tokens from storage. In the chapter 131 model, an XSS attacker got 720.0 hours per victim with tokens in storage and an infostealer 445.1. Our current response to suspicious sessions signs people out on every IP change, which in the same model caught 192 of 200 replayed sessions and signed out 24,963 legitimate ones a day. Fraud operations want fewer takeovers; support wants fewer sign-outs; and a bad build last quarter showed we cannot tell which sessions ran which build (chapter 135).

## Options considered

| Option | Cost to adopt | Effect on the key metric | Risk | Reversibility |
|--------|---------------|--------------------------|------|---------------|
| Keep current (tokens in storage, sign out on IP change) | none | 720.0 attacker hours per XSS victim, 445.1 per infostealer victim; 24,963 people signed out a day | high: takeovers keep rising | two-way |
| Tokens in memory, renewed through the identity provider's cookie | low | XSS limited to 1.5 hours; infostealers unchanged at 445.1 (chapter 131) | medium: the cookie becomes the prize | two-way |
| Backend for frontend (BFF) with an HttpOnly 30-day session cookie | medium: a BFF on every request path | XSS limited to 0.5 hours of riding the open page; infostealers unchanged at 445.1 | medium | two-way |
| BFF with 12-hour absolute sessions | medium | infostealer access 5.9 hours, at 20 sign-ins per person a month | medium: "remember me" pressure | two-way |
| BFF, device-bound sessions (DBSC) where supported, passkey step-up on network, country or user agent changes, build ids on every request | high: BFF, DBSC registration and refresh endpoints, step-up flows, session records by build | XSS 0.5 hours; infostealer access 180.0 hours with 60% support; 164 of 200 replays caught with 172 signed out, 183 with failed bound refreshes; sessions revocable by build (chapters 131, 135) | low | two-way: each part can be turned off separately |

## Decision

The browser holds no access or refresh tokens. A backend for frontend on our own origin keeps them and gives the browser a `__Host-` prefixed, HttpOnly, `Secure`, `SameSite=Lax` session cookie with a 30-day absolute limit. Where the browser supports Device Bound Session Credentials, the BFF registers a device key at sign-in and issues a 10-minute cookie that refreshes only with a signature from that key; a failed bound refresh ends the session. A sign-in from a new device, or a session whose network, country or user agent changes, must pass a passkey step-up before it can export data, change payees or reach admin settings; we never sign people out for an IP change alone. Every request carries the build id, and the session record keeps the builds it saw, so an incident can revoke exactly the sessions that ran a bad build and every token issued while it was live (chapter 135). Sign-out revokes the session on the server and sends `Clear-Site-Data: "cache", "cookies", "storage"`. We give up direct calls from the browser to our API and partners' APIs, accept a BFF on every request path, and accept that 40% of browsers keep the full exposure of an unbound session until DBSC support grows.

## Consequences

- Every API call goes through the BFF; it adds a hop and needs the same availability as the API.
- The step-up flow must work with screen readers and password managers, and with a fallback for people without a passkey.
- Session records grow by device key, builds seen and step-up history; support can see them and end any session.
- Partner integrations that called our API from the browser move to server-to-server calls with their own credentials.
- Local development runs the BFF too, so the session behaves the same everywhere.

## Fitness function

- A test loads the app, runs script in the page and asserts that no token-shaped value is readable from storage, cookies or globals.
- A test copies the session cookie to another browser profile without the device key and expects the session refused within 10 minutes where DBSC is enabled.
- A test changes the client's network and expects a step-up prompt on export, not a sign-out.
- A test sends requests with a revoked build id and expects the session revoked and `Clear-Site-Data` on the next response.
- A weekly report counts sign-outs by cause and step-ups by trigger, and alerts when sign-outs for network changes are above zero.

## Revisit when

- DBSC reaches the browsers and platforms most customers use (it shipped first in Chrome on Windows), so the unbound fallback can shrink or end.
- Passkey enrollment passes 80%, so step-up can use passkeys only.
- Infostealers move to staying on the device and acting through the browser there, which DBSC does not prevent.
