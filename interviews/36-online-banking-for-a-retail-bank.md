# Interview 36 · Design online banking for a retail bank

> 45-minute frontend system design mock. Level: L6. Chapters: 130, 131, 133, 134.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Customers, actions, sign-in methods, third parties, regulators, what the bank's own packages are |
| Estimate | 5 | Customers, sign-ins a day, attack volume, payments, sessions, release cadence |
| API and client model | 5 | Backend for frontend, session cookie, step-up, payment authorization, version endpoint |
| Component tree | 10 | Sign-in, accounts, payments, payee management, consent pages for third parties, security settings |
| Deep dives | 15 | Stolen sessions, credential stuffing and enumeration, clickjacking on consent, the bank's own packages |
| Wrap | 5 | Rollout, fraud metrics, what is out of scope |

## Clarifying questions

1. Who are the customers? → 6 million people and 200,000 small businesses; many sign in on shared family laptops.
2. What can they do on the web? → See balances and statements, pay bills, send transfers, add payees, and approve third-party apps under open banking rules.
3. How do they sign in? → Password plus a code today; passkeys are rolling out, and about a third have enrolled.
4. What does the regulator require? → Strong customer authentication for payments, with the amount and payee bound to the approval.
5. Which third parties touch the page? → None on signed-in pages; marketing pages have analytics and a chat widget.
6. Does the bank publish packages? → Yes: a design system and a web SDK that fintech partners install from npm.
7. What fraud do we see? → Credential stuffing every week, infostealer malware on customers' machines, and scam pages that frame or mimic our consent screens.
8. How often do we ship? → Twice a week, with a change freeze around month end.
9. Which browsers? → Current evergreen browsers; many customers on older Safari versions.

## Client-cost estimate

- **Sign-ins:** 4 million a day, with 1.5 million stuffing attempts on a typical day from tens of thousands of residential addresses.
- **Sessions:** 2 million active; a session lives 12 hours at most and 15 minutes idle on payment pages.
- **Payments:** 3 million a day; 1% to new payees, which carry most of the fraud.
- **Consents:** 50,000 third-party app approvals a day.
- **Packages:** the SDK is installed in about 900 partner apps' CI pipelines.

## API and client model

- `POST /bff/session` exchanges the sign-in result for an HttpOnly, `__Host-` session cookie; no access or refresh tokens reach the browser.
- `POST /bff/session/refresh` runs Device Bound Session Credentials where supported, so the cookie lives minutes and refreshes with a signature from a device key.
- `POST /bff/payments` returns `step_up_required` with a challenge bound to the amount and payee; the passkey assertion signs that challenge.
- `GET /bff/consents/:id` renders the open banking consent page, sent with `frame-ancestors 'none'`.
- `GET /version` returns `{ latest, revoked, minimum }`, and every request carries the build id.
- Sign-in, reset and sign-up answer with the same message and timing whether or not the account exists.

## Component tree

```text
App shell (version check, session timer, no third-party scripts)
  SignIn (passkey first, password fallback, breach check on set)
  Accounts (balances, statements)
  Payments (amount, payee, review, step-up)
    PayeeManager (new payee, confirmation of payee name)
  ConsentPage (third-party app, scopes, Authorize with gesture check)
  SecuritySettings (passkeys, devices, sessions, sign out everywhere)
```

## Deep dives

- [131 session theft and device-bound sessions](../chapters/part-25/131-session-theft-and-device-bound-sessions/): tokens in `localStorage` gave an XSS attacker 720.0 hours per victim and an infostealer 445.1; a BFF cut XSS to 0.5 hours of riding the open page, a 12-hour session cut infostealer access to 5.9 hours, and device-bound sessions cut it to 180.0 where only 60% of browsers support them; signing out on IP changes caught 192 of 200 replays but signed out tens of thousands, while a passkey step-up on network changes caught 164 with 172 signed out. So the bank uses a BFF with short absolute sessions, DBSC where available, and step-up on network or device changes rather than blanket sign-outs.
- [133 account takeover and abuse defense](../chapters/part-25/133-account-takeover-and-abuse-defense/): lockout and IP limits left every stuffing takeover in place and locked out 604 real people; breach-list checks cut takeovers to 1,981 and a new-device step-up to 71; uneven hashing still identified customers by timing; a puzzle on every sign-up blocked 303 assistive technology users. So the bank checks passwords against breach lists, steps up on new devices, answers the same way everywhere, and never puts a visual puzzle in front of every customer.
- [130 clickjacking and UI redressing](../chapters/part-25/130-clickjacking-and-ui-redressing/): `frame-ancestors` left every double-click swap in a top-level window, and a gesture check stopped them; disabling buttons until the mouse moves locked out 363 screen reader and voice control users, while asking for a second click locked out none. So consent and payment buttons ask for a second click when no gesture came first, framing is refused everywhere, and payments of any size require a passkey approval bound to the amount.
- [134 package publishing and build provenance](../chapters/part-25/134-package-publishing-and-build-provenance/): with long-lived tokens a worm reached thousands of maintainers in a week, 2FA on local publishing left 244, trusted publishing left 23, and a reviewed release environment left only the seeds; on the install side a 1-day release age cut malicious install runs from 765 to 496 and blocking install scripts cut them to 0. So the SDK and design system publish only through trusted publishing with a reviewed environment and provenance, and the bank's own CI blocks install scripts and waits a day for new versions.

## Accessibility and security

Sign-in supports passkeys with a password fallback that works with password managers; errors are announced and never reveal whether an account exists. Payment review reads the amount and payee aloud in order, and the second-click prompt is a real button with clear text, not a hidden timer. Session timeouts warn before they expire and save the payment draft. No third-party script runs on any signed-in page, and the consent page refuses to be framed.

## Wrap

Keep tokens off the browser, make stolen sessions short-lived or bound to the device, stop credential stuffing with breach checks and step-up instead of lockouts, make every approval show intent the attacker cannot borrow, and publish the bank's own packages so that a stolen laptop token cannot ship a release. Watch takeovers per million sign-ins, step-up rates, sessions refreshed without a device key, second-click prompts on consent pages, and every publish of the bank's packages.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Builds sign-in and reset forms that give the same answer and timing for every email.
- **Senior:** Builds the consent page's gesture check with an accessible second-click prompt.
- **Senior:** Implements the session timer, warning and draft saving on payment pages.
- **Staff:** Designs the BFF session, DBSC refresh and step-up triggers.
- **Staff:** Designs payment authorization bound to amount and payee with passkeys.
- **Staff:** Sets up trusted publishing, provenance and install policies for the bank's packages.
- **Principal:** Sets the fraud and lockout budget with the fraud team and the regulator in mind.
- **Principal:** Decides where friction goes: which actions step up, which never do.
- **Principal:** Owns the supply chain promise the bank makes to partner developers.

## Red flags

- Access or refresh tokens in browser storage
- Account lockout as the main stuffing defense
- "No account found with that email" anywhere
- A consent or payment button that accepts the first click after the page appears
- Signed-in pages with analytics or chat scripts
- The bank's npm packages published from a laptop token

## Follow-ups

1. How would you handle a customer whose passkey device was lost on holiday?
2. How would you support customers on browsers without DBSC or passkeys?
3. A scam page tells customers to read a code aloud on the phone. What can the frontend do?
4. How would you detect sessions being replayed from a proxy near the customer?
5. How do partner apps verify that the SDK they installed came from the bank's pipeline?
6. What does the incident runbook say if the SDK is found compromised?
