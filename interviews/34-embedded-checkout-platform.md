# Interview 34 · Design an embedded checkout platform

> 45-minute frontend system design mock. Level: L6. Chapters: 123, 124, 127.

## Time box

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Who embeds it, what the merchant controls, card data scope, regions, versions |
| Estimate | 5 | Merchants, checkouts a day, scripts on merchant pages, regions, release cadence |
| API and client model | 5 | Loader script, checkout frame, message protocol, sessions, telemetry |
| Component tree | 10 | Loader, checkout frame, card fields, wallet buttons, 3-D Secure, result events |
| Deep dives | 15 | Card fields the page cannot read, embedding on unknown sites, keeping EU data in the EU |
| Wrap | 5 | Rollout, metrics, what is out of scope |

## Clarifying questions

1. Who embeds the checkout? → 30,000 merchants, from small shops on page builders to marketplaces with their own engineering teams.
2. What does the merchant control? → Colors, fonts, layout of fields, which payment methods show, and the success page.
3. Must card data stay off merchant pages? → Yes: merchants want the short self-assessment, so card numbers are typed only into our frames.
4. Do shoppers sign in? → Optionally, to a saved-cards profile that works across merchants.
5. Which regions? → EU merchants bought EU data residency; others run in the US.
6. How do versions ship? → We release every week; merchants never redeploy for a fix.
7. What do merchants listen for? → Ready, resize, payment succeeded, payment failed, and 3-D Secure challenges.
8. What do we report to merchants? → Conversion, errors by step, and fraud signals, without card data.
9. Which browsers? → Every current browser, including Safari and Firefox, which block third-party cookies by default.

## Client-cost estimate

- **Merchants:** 30,000 sites, each with 10 to 40 other scripts on the checkout page.
- **Checkouts:** 3 million a day, peaking at 10 times the average during sales.
- **Shoppers abroad:** about 12% of EU merchants' shoppers pay from outside the EU on a given day.
- **Releases:** weekly, with a breaking change to the host-facing API about twice a year.
- **Telemetry:** six event streams per checkout (errors, performance, steps, fraud signals, wallets, support).

## API and client model

- `<script src="https://js.pay.example/v3/loader.js" integrity="sha384-...">` creates the frames and relays events; merchants pass `apiVersion`.
- `POST /checkout-sessions` (from the merchant's server) returns a client secret scoped to one amount, currency and merchant.
- `GET /frames/card?session=` serves the card fields from our origin with `frame-ancestors` limited to the merchant's registered sites.
- `postMessage` protocol `pay-v3` with `ready`, `resize`, `change`, `submit`, `succeeded`, `failed`; every message checks origin, source and version.
- `POST /telemetry` goes to a first-party collector in the merchant's region, which removes personal data before forwarding.
- Client state: the session, field validity per frame, the current step, and the negotiated API version.

## Component tree

```text
Loader (on merchant page: config, frame creation, height sync, event relay)
  CheckoutFrame (our origin: session, steps, theming tokens)
    CardFields (number, expiry, CVC, each in its own frame)
    WalletButtons (Apple Pay, Google Pay where available)
    ChallengeFrame (3-D Secure, shown as a modal by the loader)
    ResultView (success or failure, events to the merchant)
```

## Deep dives

- [123 payment pages and script integrity](../chapters/part-24/123-payment-pages-and-script-integrity/): with nothing checked, skimming code ran 1,954 days per 1,000 pages a year, a CSP allowlist cut that to 860, and moving card fields into the provider's iframe left 0 with one script on the page; a weekly scan from a data centre never noticed 598 of 1,000 incidents while browser reports and a daily scan together cut the average run from 27.6 days to 2.7; allowing everything a report-only phase saw put 85 skimmers on the allowlist. So card fields live only in our frames, our own frame pages carry a strict CSP with `Integrity-Policy`, and we give merchants a script inventory and report endpoint for the page around them.
- [124 embeddable widgets](../chapters/part-24/124-embeddable-widgets/): adding markup to the host page looked wrong on 532 of 1,000 hosts and broke 153, a shadow root still shared scripts (77 collisions), and an iframe that reports its height fixed every host; a normal cookie left 37.8% of visits stuck signed out, so the saved-cards profile uses partitioned cookies or storage access on a click; always serving the latest version broke each host for 366.3 days while a host-named API version broke nothing. So the loader is small and versioned by major, behavior is pinned by `apiVersion`, and every message is validated.
- [127 data residency in the frontend](../chapters/part-24/127-data-residency-in-the-frontend/): browser tools on default regions sent 2,450.8 personal events per 1,000 views out of the EU, and an EU collector that swaps personal data for tokens cut that to 8.5 with every error still debuggable; terminating TLS at the nearest data centre decrypted 12,056 personal responses a day outside the EU while EU-only processing decrypted none at 140 ms from abroad. So EU sessions use EU hostnames end to end, static loader files stay on the global edge, and telemetry goes through a regional collector.

## Accessibility and security

Card fields are real inputs with labels, autocomplete hints and error text linked by `aria-describedby`; the frames carry titles, and focus moves between frames in order with no traps. The 3-D Secure challenge is announced and returns focus when it closes. The loader never reads the merchant's page and posts nothing private with `"*"`. Client secrets are single-use and scoped to one amount, and our frame pages refuse to load inside sites the merchant did not register.

## Wrap

Keep card data inside our frames with a strict CSP, give merchants the tools to protect the page around them, embed through a small versioned loader with a validated message protocol, keep EU sessions and telemetry in the EU, and ship weekly without breaking anyone by pinning behavior to the merchant's API version. Watch checkout conversion per version, frame load failures, protocol rejections, CSP and integrity reports from our frames, and personal events leaving each region.

## Level expectations

Scored against [LEVELS.md](LEVELS.md).

- **Senior:** Builds accessible card fields across frames with correct focus order and error text.
- **Senior:** Implements height sync and the message protocol with origin and version checks.
- **Senior:** Keeps card numbers out of the merchant page and out of telemetry.
- **Staff:** Designs loader versioning, `apiVersion` pinning and the retirement of old majors.
- **Staff:** Designs signed-in profiles that work with third-party cookies blocked.
- **Staff:** Designs regional hostnames, the regional collector and the edge split.
- **Principal:** Sets the security promise to merchants, including what they must do on their own page.
- **Principal:** Decides which behaviors are pinned and for how long, and who pays for old versions.
- **Principal:** Owns the residency contract and its documented exceptions.

## Red flags

- Card inputs rendered into the merchant's DOM
- A loader that changes behavior for every merchant on release day
- `postMessage` with `"*"` and no origin check
- Saved cards that depend on third-party cookies
- Error tracking that sends shopper emails to another region
- No way for a merchant to see which scripts run around the checkout

## Follow-ups

1. How would you support a merchant whose CSP blocks your loader?
2. How would you roll out a breaking change to the event names?
3. What happens when a 3-D Secure challenge times out inside a frame?
4. How would you detect a merchant page that draws a fake card form over yours?
5. How do you test the checkout on 30,000 different host pages?
6. How would you let an EU shopper use a saved card on a US merchant?
