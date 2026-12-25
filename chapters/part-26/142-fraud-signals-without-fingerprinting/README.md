# 142 · Fraud Signals without Fingerprinting

> Level: L6 · Part 26 · Builds on: 76, 115, 133

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/142-fraud-signals-without-fingerprinting/).
<!-- casebook:end -->

## The problem

Fraud teams like device fingerprints: dozens of browser and device properties hashed into an ID that survives cleared cookies and often private windows. W3C guidance on fingerprinting treats that as a privacy harm, because it re-identifies people who cleared their cookies precisely to avoid being recognised. In the EU, the EDPB's 2024 guidelines on Article 5(3) of the ePrivacy Directive build on an earlier opinion that already placed fingerprinting in scope: reading information from a user's device needs consent unless it is strictly necessary for a service the user asked for.

And the fingerprint is not that good at its job. In the demo, a store blocking devices seen on other accounts lets $164121 of $242938 in attempted fraud through, because most fraudsters use tools that present a fresh fingerprint each time. Meanwhile it blocks 3015 honest customers whose families or identical phones share one. This chapter compares the fingerprint with signals the store already owns, with Private State Tokens, and with step-up instead of blocking. It ends with card testing, where the choice of what to rate-limit decides who gets hurt.

## How it works

![Diagram: first-party signals, then trust tokens, then step-up](diagram.svg)

`sessions` draws 100,000 honest checkouts and 2,000 fraudulent ones. 60% of fraudsters use an antidetect browser, so their fingerprint looks new; 3% of honest customers share a fingerprint with another account. First-party signals (account age, card and address mismatches, cards per account, velocity) flag 70% of fraud and 5% of honest sessions. Half of honest browsers and 5% of fraudulent ones hold a Private State Token from an issuer that vouched for them earlier.

`score` compares the signal sets. The fingerprint let $164121 through and blocked 3015 honest customers. First-party signals let $76410 through but blocked 5006. Exempting sessions with a token from a trusted issuer cut honest blocks to 2532 and let $87188 through, since a few fraudsters had farmed tokens. Asking flagged sessions to step up with a passkey or 3-D Secure instead of blocking them cut honest blocks to 264, with 2532 people asked to step up, and let $110224 through, since 15% of fraudsters pass a step-up.

`consent` adds the law. Fingerprinting everyone without asking read 35772 EU sessions without consent. Asking for consent in the EU let $189175 through, more than any other option, because the people who decline are disproportionately fraudsters: a consent-gated signal is missing exactly where it is needed. Blocking everyone who declines stopped them but blocked 16476 honest customers. First-party signals, tokens and step-up with no fingerprint at all let $110224 through and blocked 264.

`charges` runs a day of card testing: 5,000 small charges with stolen cards from 1,200 proxy addresses and 12 card ranges, among 50,000 honest checkouts. `limit` tries velocity keys. Five attempts per IP address an hour answered all 5000 tests, because the attacker rotates addresses, and blocked 1043 honest buyers behind shared addresses such as carrier NAT and offices. Closing a card range to small charges for the rest of the hour after 10 declines answered 2868 and blocked 229. Requiring a passkey or token for guest checkout once declines spike answered 460, blocked 924 and challenged 19225 honest guests for the rest of the day.

## The code

- [`sessions`, `SIGNALS`, `flagged`, `score`](fraud-signals-without-fingerprinting.ts): fraud through and honest customers blocked, by signal set
- [`CONSENT`, `consent`](fraud-signals-without-fingerprinting.ts): what consent does to a fingerprint signal
- [`charges`, `LIMITS`, `limit`](fraud-signals-without-fingerprinting.ts): card tests answered and honest checkouts hurt, by velocity key

## Run it

```bash
npx tsx chapters/part-26/142-fraud-signals-without-fingerprinting/demo.ts
npx vitest run 142-fraud-signals-without-fingerprinting
```

<!-- demo-output:start -->
```text
MODEL: a store's checkout, 100,000 honest sessions and 2,000 fraudulent ones a month, 35% of them in the EU
[1/3] Which signals: $242938 of fraudulent orders attempted
signals                                                        fraud let through ($)  honest customers blocked  honest customers asked to step up
-------------------------------------------------------------  ---------------------  ------------------------  ---------------------------------
a device fingerprint, blocking devices seen on other accounts  164121                 3015                      0
first-party account, payment and velocity signals              76410                  5006                      0
plus a Private State Token from a trusted issuer               87188                  2532                      0
plus a step-up instead of a block for flagged sessions         110224                 264                       2532
[2/3] A fingerprint needs consent in the EU unless strictly necessary; fraudsters decline
approach                                                  fraud let through ($)  honest customers blocked  EU sessions read without consent
--------------------------------------------------------  ---------------------  ------------------------  --------------------------------
fingerprint everyone, asking no one                       164121                 3015                      35772
fingerprint in the EU only with consent                   189175                 2606                      0
fingerprint with consent, block EU sessions that decline  112267                 16476                     0
first-party signals, tokens and step-up, no fingerprint   110224                 264                       0
[3/3] A day of card testing: 5,000 small charges with stolen cards among 50,000 honest checkouts
velocity limit                                                      card tests answered  honest checkouts blocked  honest checkouts challenged
------------------------------------------------------------------  -------------------  ------------------------  ---------------------------
no limits                                                           5000                 0                         0
5 attempts per IP address an hour                                   5000                 1043                      0
close a card range to small charges for the hour after 10 declines  2868                 229                       0
after a decline spike, guest checkout needs a passkey or token      460                  924                       19225

RESULT: a device fingerprint let $164121 of fraud through and blocked 3015 honest customers; first-party signals $76410 and 5006; adding Private State Tokens 2532 blocked; a step-up instead of a block $110224 with 264 blocked and 2532 asked to step up
        fingerprinting without asking read 35772 EU sessions without consent; asking let $189175 through because fraudsters decline; blocking those who decline stopped them but blocked 16476 honest customers; no fingerprint at all $110224 and 264
        with no limits 5000 card tests got an answer; a per-IP limit 5000 while blocking 1043 honest buyers on shared addresses; closing stolen card ranges 2868 and 229; a step-up for guests after a decline spike 460, blocking 924 and challenging 19225
```
<!-- demo-output:end -->

## Trade-offs

First-party signals are data you already hold for the purchase itself, so they raise fewer consent questions than reading the device, though they still need a privacy notice and retention limits (chapter 76). They are weaker on a customer's first visit, which is where tokens and step-up help. Whether fraud prevention counts as strictly necessary under Article 5(3) is a question for counsel; the demo assumes it needs consent, and shows that even with consent a fingerprint is a weak signal against people who can change it.

Step-up costs friction and some fraud: a fraction of fraudsters pass a passkey or 3-D Secure challenge, and some honest people abandon. It is still cheaper than blocking honest customers: in [Stripe's fraud report](https://stripe.com/guides/state-of-online-fraud), 33% of consumers said they would not shop again at a business after a false decline. Private State Tokens depend on issuers you trust and on browser support, and Chrome's docs note that issuing one stores data on the device, so it needs its own Article 5(3) analysis; treat a token as a reason to trust more, never as the only gate. For card testing, key limits on what the attacker cannot rotate cheaply (the card range, the merchant account's decline rate, the guest checkout path) rather than on IP addresses, which are cheap for attackers and shared by honest people. A spike-triggered step-up stops testing fast but challenges every guest until it ends, so scope it to small charges and end it automatically.

**Model limits:** fraud and honest rates for every signal, token holding, consent rates and step-up pass rates are assumptions; signals are independent; a flagged session is blocked or stepped up with no manual review; card tests are all treated as declines; honest buyers behind shared addresses always exceed the per-IP limit; the read-without-consent column counts fingerprint reads only, not token checks.

## How it's done in production

- [EDPB Guidelines 2/2023 on the technical scope of Article 5(3) of the ePrivacy Directive](https://www.edpb.europa.eu/documents/guideline/guidelines-22023-on-technical-scope-of-art-53-of-eprivacy-directive_en): which techniques count as gaining access to a device, building on the 2014 opinion that covered fingerprinting
- [W3C: Mitigating browser fingerprinting in web specifications](https://www.w3.org/TR/fingerprinting-guidance/): kinds of fingerprinting, including cookie-like re-identification that survives clearing cookies
- [Chrome: Private State Tokens](https://developer.chrome.com/docs/privacy-security/private-state-tokens): issuers vouch for a browser after account use, a transaction or a challenge, and redeemers check the token without passive tracking
- [OWASP Credential Stuffing Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html): multi-factor checks, and why IP blocking should never be the sole or primary defense

## Interview angle

1. Why not just fingerprint devices to stop fraud? *Hint:* Fraudsters present fresh fingerprints and families share them: $164121 of fraud through and 3015 honest customers blocked, plus a consent problem in the EU. *Follow-up:* Which fraud would a fingerprint still catch?
2. What happens to a consent-gated fraud signal? *Hint:* Fraudsters decline; asking for consent let $189175 through, the most of any option, and blocking decliners blocked 16476 honest customers. *Follow-up:* What other signals select against you this way?
3. What first-party signals would you use at checkout? *Hint:* Account age, card and address mismatches, cards per account and velocity: $76410 through, but 5006 honest blocks when they block. *Follow-up:* How do you handle a customer's first visit?
4. What is a Private State Token, and what does it buy you? *Hint:* An issuer vouches for a browser, and you check the token without tracking the person; exempting holders cut honest blocks from 5006 to 2532. *Follow-up:* What happens when fraudsters farm tokens?
5. Should a flagged checkout be blocked or asked to step up? *Hint:* Step-up cut honest blocks to 264 with 2532 challenges, letting $110224 through because some fraudsters pass. *Follow-up:* Which step-up would you pick for a returning customer?
6. Why are per-IP limits a poor defense against card testing? *Hint:* Attackers rotate proxy addresses: all 5000 tests answered while 1043 honest buyers on shared addresses were blocked. *Follow-up:* What key would you limit instead?
7. How would you stop a card-testing run within an hour? *Hint:* Watch the decline rate and step up guest checkout when it spikes: 460 tests answered, at the price of 19225 challenged guests that day. *Follow-up:* How would you narrow who gets challenged?
8. How do you explain a fraud decision to a customer or a regulator? *Hint:* Weighted first-party signals with named reasons, logged per decision, and a step-up path instead of a silent block. *Follow-up:* How long do you keep those reasons?

## Red flags

- A device fingerprint read on every visit with no consent analysis
- Blocking customers who decline consent
- Per-IP rate limits as the main defense against card testing
- Blocking instead of stepping up for medium-risk sessions
- Fraud scores with no recorded reasons
- Treating one trust token as proof of a good customer

## Challenges

1. **`slidingLimiter`**: a per-key limiter that allows a hit when fewer than the limit of earlier allowed hits fall within the window before it (a hit exactly one window ago no longer counts), records only allowed hits, keeps keys separate, and throws an error mentioning "backwards" when time decreases.
2. **`riskAction`**: sum the weights of the signals present (negative weights for trust signals such as a token), return "block" at or above the block band, "step up" at or above the step-up band and "allow" otherwise, list present signals with positive weight, highest weight first, then by name, and throw an error naming any unknown signal.

```bash
npx vitest run --config vitest.challenges.config.ts 142-fraud-signals-without-fingerprinting
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-26/142-fraud-signals-without-fingerprinting).

## Go further

- [Chapter 76](../../part-17/76-privacy-and-consent-architecture/) (privacy and consent architecture): where the consent decision and retention rules live
- [Chapter 115](../../part-23/115-recognizing-agent-traffic/) (recognizing agent traffic): signals for automation that do not identify people
- [Chapter 133](../../part-25/133-account-takeover-and-abuse-defense/) (account takeover and abuse defense): step-up and velocity limits at sign-in
- [Chapter 138](../138-agentic-browsers-on-your-site/) (agentic browsers on your site): risk-based step-up for agents with the user's session
- [Chapter 123](../../part-24/123-payment-pages-and-script-integrity/) (payment pages and script integrity): the checkout page these signals protect
