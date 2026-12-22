# Interview 38 · Design a ticketing marketplace for sale day

> 45-minute frontend system design mock. Level: L6. Chapters: 137, 138, 139, 142.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Buyers, sale-day traffic, sign-in methods, extensions and agents, fraud, regions and consent |
| Estimate | 5 | Visitors, checkouts, card testing, agents, extension users, sign-in mix |
| API and client model | 5 | Sign-in with FedCM and redirect, session, risk decision, step-up, checkout, resale listings |
| Component tree | 10 | Event page, queue, seat map, checkout, resale, account, the company's own browser extension |
| Deep dives | 15 | Federated sign-in, fraud without fingerprinting, agentic browsers, extensions |
| Wrap | 5 | Rollout, sale-day metrics, what is out of scope |

## Clarifying questions

1. Who buys? → Fans worldwide, 35% in the EU; most sign in with a social account, some with email and passkeys.
2. What does sale day look like? → A big tour opens at 10:00; 2 million people arrive in the first hour for 300,000 tickets.
3. What fraud do we see? → Scalper bots, card testing with stolen cards, and resale listings for tickets that do not exist.
4. Do agents buy tickets? → Yes: some fans send AI browser agents with their own session; we must not let a hijacked agent buy or resell.
5. Is there a browser extension? → The company ships one that alerts fans when presale opens and fills their saved details.
6. How do people sign in? → Google, Apple and an email link today; the product wants one-tap sign-in on the event page.
7. What does legal require? → Consent before reading anything from the device in the EU unless strictly necessary, and no tracking across sites.
8. What can fail on sale day? → Payment provider limits, queue overload, and support lines when honest fans are blocked.
9. Which browsers? → Current evergreen browsers, many on phones; Safari blocks third-party cookies.

## Client-cost estimate

- **Visitors:** 2 million in the first hour; 30,000 checkouts a minute at peak.
- **Fraud:** scalpers make up a few percent of sessions; card testing runs of thousands of small charges from rotating proxies.
- **Agents:** a few percent of checkouts come from agentic browsers acting with a fan's session.
- **Extension:** 400,000 installs; it reads the event pages and fills checkout forms.
- **Sign-in:** most fans use a federated provider, so a broken sign-in on sale day blocks most buyers.

## API and client model

- `POST /auth/fedcm` receives the identity provider's token from FedCM with a nonce bound to this browser session; the redirect flow uses the same endpoint and checks.
- `POST /checkout/risk` returns allow, step up or block with named reasons from first-party signals and any Private State Token; no device fingerprint is read.
- `POST /checkout` requires a passkey or 3-D Secure step-up when risk says so, bound to the seats and the amount.
- `POST /resale/listings` lists only tickets the seller holds, and requires a step-up for a new payout account.
- `GET /extension/config` tells the extension which origins it may talk to; the site accepts messages only from that extension's ID, and actions need a confirm in the extension popup.
- `GET /events/:id` renders the event page with user content (reviews, resale descriptions) marked as untrusted for agents.

## Component tree

```text
App shell (session, version check, strict CSP)
  EventPage (details, reviews marked untrusted, one-tap sign-in)
  Queue (fair-order waiting room, status announced)
  SeatMap (accessible list view alongside the map)
  Checkout (risk decision, step-up, payment)
  Resale (listings, payout setup with step-up)
  Account (sign-in methods, linked providers, sessions)
Extension (presale alerts, autofill, popup confirm for actions)
```

## Deep dives

- [139 FedCM and federated sign-in](../chapters/part-26/139-fedcm-and-federated-sign-in/): an iframe button that needs third-party cookies left 2376 sign-ins unable to work and let the provider see 34543 page views with no sign-in; FedCM with a redirect fallback completed 4960 with 0 page views seen; a session-bound nonce stopped all takeovers and login CSRF, and linking accounts on a matching email gave 100 takeovers. So one-tap sign-in uses FedCM with a redirect fallback, every token is checked for signature, issuer, audience and a session-bound nonce, and accounts link only after the fan signs in to both.
- [142 fraud signals without fingerprinting](../chapters/part-26/142-fraud-signals-without-fingerprinting/): a device fingerprint let $164121 of fraud through and blocked 3015 honest customers; asking for consent let $189175 through because fraudsters decline; first-party signals with Private State Tokens and step-up instead of blocking blocked 264; for card testing a per-IP limit answered all 5000 tests while blocking 1043 honest buyers on shared addresses, and a step-up for guests after a decline spike answered 460. So risk uses first-party signals and tokens, flagged checkouts step up instead of failing, and card testing is limited by card range and decline spikes, never by IP.
- [138 agentic browsers on your site](../chapters/part-26/138-agentic-browsers-on-your-site/): rendering user content as written gave agents 5813 hijacks at 11.2%, and stripping hidden text, reader reports and a scanner cut that to 66; with nothing but the session, hijacked agents did 2208 harmful actions, an in-page dialog changed nothing, and risk-based step-up cut it to 224 for 1.2 prompts per user a month; blocking detected automation lost 17500 tasks and still allowed 1435. So reviews and resale descriptions are marked untrusted, purchases and resale listings step up on risk outside the page, and agents are not blocked by guesswork.
- [137 browser extensions](../chapters/part-26/137-browser-extensions/): acting on every message let hostile pages trigger 1966 users' extensions, checking event.source still 833, and a confirm in the popup 0 for 12 confirmations a year; per-site host grants kept a compromised update to 4 sites; tokens in localStorage let 686 sessions be used elsewhere. So the extension asks only for the company's own origins, accepts messages only through externally_connectable from those origins, confirms any action in its popup, and the site keeps sessions in HttpOnly cookies bound to the device.

## Accessibility and security

The waiting room announces position changes politely and never relies on a countdown alone. The seat map has a list view with the same filters. Step-up prompts use the browser's passkey or 3-D Secure dialog, never a puzzle, and a blocked checkout says what to do next. One-tap sign-in falls back to a full redirect that works with every assistive technology. The extension's popup confirm is a real button with the action and the amount in text.

## Wrap

Make sign-in work in every browser with FedCM and a redirect, verify every token and bind it to the session, fight fraud with signals the company owns and step-up instead of fingerprints and blocks, treat user content as untrusted input for agents and put purchases behind risk-based step-up, and keep the company's own extension narrow and confirm-gated. Watch sign-in completion by browser, honest checkouts blocked, step-up rate and pass rate, card tests answered per hour, agent purchases stepped up, and extension messages refused.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Builds the FedCM button with a redirect fallback and clear errors.
- **Senior:** Builds the accessible waiting room and the list view of the seat map.
- **Senior:** Builds the step-up prompt and the blocked-checkout message.
- **Staff:** Designs token checks, the session-bound nonce and account linking rules.
- **Staff:** Designs the risk decision from first-party signals and tokens, with named reasons.
- **Staff:** Designs the extension's permissions and message path with the security team.
- **Principal:** Sets the sale-day fraud and false-block budget with the payments and support teams.
- **Principal:** Decides the policy for agent purchases and resale, and how it is explained to fans.
- **Principal:** Owns the consent position on fraud signals with legal, per region.

## Red flags

- A device fingerprint read on every visit and blocking anyone who declines consent
- Per-IP limits as the main card-testing defense
- An iframe sign-in button that needs third-party cookies
- Linking accounts because the email matches
- An in-page "are you sure" as the only gate for agent purchases
- The company's extension with access to every site

## Follow-ups

1. Google sign-in fails for 20% of fans at 10:01 on sale day. What does the page do?
2. How would you tell an honest fan's agent from a scalper's bot without fingerprinting?
3. A resale description contains hidden instructions for agents. Walk through what happens.
4. The extension store auto-updates your extension with a compromised build. What can it reach?
5. How would you keep step-up from stalling the queue at 30,000 checkouts a minute?
6. How do you explain a blocked checkout to the fan and to the regulator?
