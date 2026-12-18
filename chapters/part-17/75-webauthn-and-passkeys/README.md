# 75 · WebAuthn and Passkeys

> Level: L5 · Part 17 · Builds on: 73

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/75-webauthn-and-passkeys/).
<!-- casebook:end -->

## The problem

A phishing email sends 10,000 users to `https://example-login.com`, a copy of the real sign-in page. 1,180 of them open it and 727 type what it asks for. With passwords, all 727 accounts are lost. Adding a one-time code from an app or SMS barely helps: the fake page forwards each code to the real site within seconds, so 661 are still taken over. The weakness is the same in both cases: the user decides whether the site is genuine, and a good copy fools them. Passkeys move that decision into the browser, but only if the server checks what the browser reports: a server that does not tie each sign-in to a fresh, single-use challenge accepts 200 of 200 replayed sign-ins.

## How it works

![Diagram](diagram.svg)

A passkey is a key pair scoped to a relying party ID (`RP_ID`, here `example.com`). `rpIdAllowed` is the browser's rule: a page may only ask for credentials whose RP ID is its own host or a parent domain of it. `createAuthenticator` signs a `clientData` record that contains the challenge and the page's real origin, plus a signature counter; the model signs with an HMAC where a real authenticator uses a private key. `createServer` checks the origin, the RP ID hash and the signature, and then applies one of three challenge policies.

`phishing` runs the campaign against three sign-in factors with the same visitors. On the look-alike page the browser refuses to use the `example.com` passkey, and the look-alike's own host has no passkey, so nothing is handed over and 0 accounts are taken over; even a relayed challenge would come back with the look-alike's origin inside the signed data. `replays` runs 1,000 genuine sign-ins, 117 of them finished after the tab sat open for 10-60 minutes, then replays 200 captured assertions up to a day later. Checking only the signature accepts all 200, and so does checking that the challenge was issued without consuming it. A single-use challenge with a 5-minute lifetime accepts 0 replays and turns away all 117 stale sign-ins, which retry with a fresh challenge.

## The code

- [`RP_ID`, `ORIGIN`, `rpIdAllowed`, `createAuthenticator`](webauthn-and-passkeys.ts): the browser's RP ID rule and what an authenticator signs
- [`createServer`, `signAssertion`](webauthn-and-passkeys.ts): origin, RP ID and signature checks under three challenge policies
- [`phishing`](webauthn-and-passkeys.ts): a look-alike page against passwords, one-time codes and passkeys
- [`replays`](webauthn-and-passkeys.ts): stale and replayed assertions

## Run it

```bash
npx tsx chapters/part-17/75-webauthn-and-passkeys/demo.ts
npx vitest run 75-webauthn-and-passkeys
```

<!-- demo-output:start -->
```text
MODEL: a phishing campaign sends 10000 users to https://example-login.com, a look-alike of https://example.com
[1/2] Accounts taken over, by sign-in factor (12% visit; 60% of visitors type what they are asked for)
sign-in factor              visited the look-alike  handed over a credential  accounts taken over
--------------------------  ----------------------  ------------------------  -------------------
password                    1180                    727                       727
password and one-time code  1180                    727                       661
passkey                     1180                    0                         0
[2/2] 1000 passkey sign-ins, 10% finished after the tab sat open 10-60 minutes; then 200 captured assertions are replayed
server checks                           stale sign-ins accepted  replayed assertions accepted
--------------------------------------  -----------------------  ----------------------------
signature only                          117 of 117               200 of 200
challenge checked, reusable, no expiry  117 of 117               200 of 200
single-use challenge, 5-minute TTL      0 of 117                 0 of 200

RESULT: of 1180 users who reached the look-alike, 727 lost their account with a password, 661 with a password and one-time code relayed in real time, 0 with a passkey (the browser refused the rpId).
        replayed assertions accepted: 200 of 200 checking only the signature, 200 with reusable challenges, 0 with single-use 5-minute challenges, which also turn away 117 stale sign-ins.
```
<!-- demo-output:end -->

## Trade-offs

Passkeys remove phishing and password reuse, but account recovery becomes the weak point: if a lost device can be replaced by an emailed link or an SMS code, attackers phish the recovery path instead. Synced passkeys (stored in a platform account) survive a lost phone but put trust in that account, and they usually report a signature counter of 0, so clone detection only works for device-bound keys. The RP ID is fixed at registration: choose the registrable domain (`example.com`) so every subdomain can use it, and plan for a domain migration, because passkeys do not move with it. Single-use challenges need server state with a lifetime, which a stateless token design has to add back; a challenge cookie bound to the session is the usual compromise.

**Model limits:** HMAC stands in for public-key signatures, the RP ID rule ignores the public suffix list and related origins, users act independently, one-time codes allow one previous 30-second step, and the relay delay is uniform. Real servers also check user presence and verification flags, the attestation policy and the credential's transports.

## How it's done in production

- [W3C Web Authentication Level 3](https://www.w3.org/TR/webauthn-3/) and its [RP ID rules](https://www.w3.org/TR/webauthn-3/#rp-id): what the browser enforces and what the relying party must verify
- [MDN: `PublicKeyCredentialRequestOptions`](https://developer.mozilla.org/en-US/docs/Web/API/PublicKeyCredentialRequestOptions): `challenge`, `rpId`, `allowCredentials` and `userVerification`
- [passkeys.dev](https://passkeys.dev/docs/) and [Google: passkeys for developers](https://developers.google.com/identity/passkeys): implementation guides for relying parties
- [web.dev: passkey form autofill](https://web.dev/articles/passkey-form-autofill): conditional mediation, offering passkeys in the username field
- [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html): phishing-resistant authenticators and what counts as one
- [CISA: implementing phishing-resistant MFA](https://www.cisa.gov/sites/default/files/publications/fact-sheet-implementing-phishing-resistant-mfa-508c.pdf): why codes relayed in real time do not stop phishing

## Interview angle

1. Why can't a look-alike site phish a passkey? *Hint:* The browser only offers credentials whose RP ID matches the page's own domain, and the signed data carries the real origin: 0 of 1,180 visitors handed one over. *Follow-up:* What would a subdomain takeover change?
2. Why don't one-time codes stop phishing? *Hint:* The fake page forwards the code to the real site within seconds, while it is still valid: 661 of 727 accounts were still taken over. *Follow-up:* Which second factors do resist it?
3. What must the server verify in a WebAuthn assertion? *Hint:* The challenge it issued, the origin in the client data, the RP ID hash, the signature with the stored public key and the flags. *Follow-up:* Which of these does the browser already guarantee?
4. Why must challenges be single-use and short-lived? *Hint:* Otherwise a captured assertion can be replayed: 200 of 200 accepted with reusable challenges, 0 with single-use 5-minute ones. *Follow-up:* Where do you store challenges in a stateless backend?
5. What do you choose as the RP ID, and why does it matter later? *Hint:* The registrable domain, so every subdomain can use the passkey; it cannot change without users registering again. *Follow-up:* How would you handle a rebrand to a new domain?
6. How do you handle account recovery when users sign in with passkeys? *Hint:* Recovery is now the weakest path, so require another passkey or a verified process rather than an emailed link or SMS. *Follow-up:* How do you encourage a second passkey?
7. What does the signature counter detect, and why is it often 0? *Hint:* A cloned device-bound key shows a counter that goes backwards; synced passkeys report 0, so the check cannot apply to them. *Follow-up:* Should you reject a counter that goes backwards?
8. How would you roll out passkeys to an existing password user base? *Hint:* Offer creation after a password sign-in, use form autofill to suggest them, keep passwords as fallback, and measure adoption and fallback use. *Follow-up:* When can you remove passwords?

## Red flags

- Calling one-time codes "phishing-resistant"
- Accepting assertions without checking the origin or RP ID hash
- Challenges that are reusable, never expire or are not bound to the session
- Email-link or SMS recovery for passkey accounts
- Setting the RP ID to a host that will change

## Challenges

1. **`createChallengeStore`**: single-use challenges bound to a session, with a lifetime and a cap on outstanding challenges per session that evicts the oldest.
2. **`createCredentialRegistry`**: bind each credential to one account and reject unknown credentials, another user's credential, bad signatures and counters that do not increase, while allowing authenticators that always report 0.

```bash
npx vitest run --config vitest.challenges.config.ts 75-webauthn-and-passkeys
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-17/75-webauthn-and-passkeys).

## Go further

- [Chapter 73](../73-oauth-oidc-pkce-for-spas/) (OAuth, OIDC and PKCE): what happens after sign-in: codes, tokens and sessions
- [Chapter 23](../../part-05/23-tokens-and-storage/) (tokens and storage): the session cookie that a passkey sign-in usually ends in
- [Chapter 72](../72-cors-and-preflight/) (CORS and preflight): origins, the same concept the RP ID check builds on
- [RFC 6238: TOTP](https://datatracker.ietf.org/doc/html/rfc6238): how time-based one-time codes work, and their validity window
- [Chapter 131](../../part-25/131-session-theft-and-device-bound-sessions/) (session theft) and [chapter 133](../../part-25/133-account-takeover-and-abuse-defense/) (account takeover): what attackers do once sign-in is phishing-resistant
