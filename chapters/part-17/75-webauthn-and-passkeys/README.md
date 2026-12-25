# 75 · WebAuthn and Passkeys

> Level: L5 · Part 17 · Builds on: 73

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/75-webauthn-and-passkeys/).
<!-- casebook:end -->

## The problem

A phishing email sends 10,000 users to `https://example-login.com`, a copy of the real sign-in page. 1,180 of them open it and 727 type what it asks for. With passwords, all 727 accounts are lost. Adding a one-time code from an app or SMS barely helps: the fake page forwards each code to the real site within seconds, so 661 are still taken over. The weakness is the same in both cases: the user decides whether the site is genuine, and a good copy fools them. Passkeys move that decision into the browser, but the server still has to check what the browser reports: a server that does not tie each sign-in to a fresh, single-use challenge accepts 200 of 200 replayed sign-ins.

## How it works

![Diagram: relying party, then browser rpId check, then authenticator](diagram.svg)

A passkey is a key pair scoped to a relying party ID (`RP_ID`, here `example.com`). `rpIdAllowed` is the browser's default rule: a page may only ask for credentials whose RP ID is its own host or a parent domain of it (real browsers also refuse a public suffix such as `com`). `createAuthenticator` signs a `clientData` record that contains the challenge and the page's real origin, plus a signature counter; the model signs with an HMAC where a real authenticator uses a private key. `createServer` checks the origin, the RP ID hash and the signature, and then applies one of three challenge policies; an optional origin check sets the RP ID and the origins it accepts (by default exactly `https://example.com`).

`phishing` runs the campaign against three sign-in factors with the same visitors. On the look-alike page the browser refuses to use the `example.com` passkey, and the look-alike's own host has no passkey, so nothing is handed over and 0 accounts are taken over; even a relayed challenge would come back with the look-alike's origin inside the signed data. `replays` runs 1,000 genuine sign-ins, 117 of them finished after the tab sat open for 10-60 minutes, then replays 200 captured assertions up to a day later. Checking only the signature accepts all 200, and so does checking that the challenge was issued without consuming it. A single-use challenge with a 5-minute lifetime accepts 0 replays and turns away all 117 stale sign-ins, which must retry with a fresh challenge.

**A taken-over subdomain.** The third comparison moves the fake page under the real domain. `promo.example.com` still has a DNS record pointing at a host nobody serves any more, so the attacker claims it and serves their own page there ([a subdomain takeover](https://developer.mozilla.org/en-US/docs/Web/Security/Attacks/Subdomain_takeover)). The browser's RP ID rule lets any subdomain use an `example.com` passkey, so the page relays a fresh challenge from the real site and asks for the passkey; the same 727 visitors who typed a password approve the prompt, and only the server's origin check is left. `subdomainPhish` runs those sign-ins, plus 1,000 real ones from `example.com`, `www`, `app` and `shop` (45%, 20%, 30% and 5%, the model's assumption), against five setups. Accepting any `https` subdomain let all 727 phished sign-ins through. Accepting exactly `https://example.com` stopped them but refused 552 real sign-ins from the other three hosts. A list written before `shop` launched refused its 49 sign-ins, and a list of every host that serves sign-in refused none. Narrowing the RP ID to `login.example.com` let 0 through, because the browser will not use that passkey on `promo.example.com`, but all 1,000 real sign-ins had to redirect to that host first.

## The code

- [`RP_ID`, `ORIGIN`, `rpIdAllowed`, `createAuthenticator`](webauthn-and-passkeys.ts): the browser's RP ID rule and what an authenticator signs
- [`createServer`, `signAssertion`](webauthn-and-passkeys.ts): origin, RP ID and signature checks under three challenge policies
- [`phishing`](webauthn-and-passkeys.ts): a look-alike page against passwords, one-time codes and passkeys
- [`replays`](webauthn-and-passkeys.ts): stale and replayed assertions
- [`ORIGIN_CHECKS`, `signInOrigins`, `subdomainPhish`](webauthn-and-passkeys.ts): a taken-over subdomain against five RP ID and origin-check setups

## Run it

```bash
npx tsx chapters/part-17/75-webauthn-and-passkeys/demo.ts
npx vitest run 75-webauthn-and-passkeys
```

<!-- demo-output:start -->
```text
MODEL: a phishing campaign sends 10000 users to https://example-login.com, a look-alike of https://example.com
[1/3] Accounts taken over, by sign-in factor (12% visit; 60% of visitors type what they are asked for)
sign-in factor              visited the look-alike  handed over a credential  accounts taken over
--------------------------  ----------------------  ------------------------  -------------------
password                    1180                    727                       727
password and one-time code  1180                    727                       661
passkey                     1180                    0                         0
[2/3] 1000 passkey sign-ins, 10% finished after the tab sat open 10-60 minutes; then 200 captured assertions are replayed
server checks                           stale sign-ins accepted  replayed assertions accepted
--------------------------------------  -----------------------  ----------------------------
signature only                          117 of 117               200 of 200
challenge checked, reusable, no expiry  117 of 117               200 of 200
single-use challenge, 5-minute TTL      0 of 117                 0 of 200
[3/3] https://promo.example.com is taken over: 727 of the same 1180 visitors approve the passkey prompt there; 1000 real sign-ins come from example.com, www, app and shop
RP ID; origins the server accepts               phished sign-ins accepted  real sign-ins refused  real sign-ins redirected
----------------------------------------------  -------------------------  ---------------------  ------------------------
example.com; any https subdomain                727 of 727                 0 of 1000              0
example.com; exactly https://example.com        0 of 727                   552 of 1000            0
example.com; list written before shop launched  0 of 727                   49 of 1000             0
example.com; list of every sign-in host         0 of 727                   0 of 1000              0
login.example.com; sign-in redirects there      0 of 727                   0 of 1000              1000

RESULT: of 1180 users who reached the look-alike, 727 lost their account with a password, 661 with a password and one-time code relayed in real time, 0 with a passkey (the browser refused the rpId).
        replayed assertions accepted: 200 of 200 checking only the signature, 200 with reusable challenges, 0 with single-use 5-minute challenges, which also turn away 117 stale sign-ins.
        taken-over subdomain: accepting any subdomain let 727 of 727 phished sign-ins through; exactly https://example.com refused 552 of 1000 real ones, a list written before shop launched 49, a list of every sign-in host 0; RP ID login.example.com let 0 through but redirected 1000.
```
<!-- demo-output:end -->

## Trade-offs

Passkeys resist phishing and remove password reuse, but account recovery becomes the weak point: if a lost device can be replaced by an emailed link or an SMS code, attackers phish the recovery path instead. Synced passkeys (stored in a platform or password-manager account) survive a lost phone but put trust in that account, and they usually report a signature counter of 0, so clone detection only works for device-bound keys. The RP ID is fixed at registration: choose the registrable domain (`example.com`) so every subdomain can use it, and plan for a domain migration, because passkeys do not move with it. Single-use challenges need server state with a lifetime, which a stateless token design has to add back; Google's server guide keeps each challenge in the user's session and discards it after one attempt or a set time.

The RP ID rule cannot tell your subdomains from one an attacker controls, so the origin check carries that job. Keep the RP ID on the registrable domain and accept an exact list of the hosts that serve sign-in, generated from the config that deploys them so a new host joins the list in the change that launches it. The spec says a relying party by default SHOULD NOT accept a subdomain origin, and one that does MUST NOT serve untrusted code on any allowed subdomain ([WebAuthn L3 §13.4.8](https://www.w3.org/TR/webauthn-3/#sctn-code-injection), with exact matching and allowlists in [§13.4.9](https://www.w3.org/TR/webauthn-3/#sctn-validating-origin)); a subdomain with a forgotten DNS record, or one that hosts user uploads, is that untrusted code. A dedicated sign-in host as the RP ID moves the defence back into the browser, at the cost of a redirect on every sign-in from another host, and it has to be chosen before the first passkey is registered.

**Model limits:** HMAC stands in for public-key signatures, the RP ID rule ignores the public suffix list and related origins, users act independently, one-time codes allow one previous 30-second step, and the relay delay is uniform. Real servers also check the user presence, user verification and backup flags, and apply an attestation policy at registration. The subdomain comparison fixes the host mix, assumes visitors approve a passkey prompt as often as they type a password, and leaves out what else a taken-over subdomain can do, such as reading cookies set for the parent domain.

## How it's done in production

- [W3C Web Authentication Level 3](https://www.w3.org/TR/webauthn-3/) and its [RP ID rules](https://www.w3.org/TR/webauthn-3/#rp-id): what the browser enforces and what the relying party must verify
- [MDN: `PublicKeyCredentialRequestOptions`](https://developer.mozilla.org/en-US/docs/Web/API/PublicKeyCredentialRequestOptions): `challenge`, `rpId`, `allowCredentials` and `userVerification`
- [passkeys.dev](https://passkeys.dev/docs/) and [Google: passkeys for developers](https://developers.google.com/identity/passkeys): implementation guides for relying parties
- [web.dev: passkey form autofill](https://web.dev/articles/passkey-form-autofill): conditional mediation, offering passkeys in the username field
- [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html): phishing-resistant authenticators and what counts as one
- [CISA: implementing phishing-resistant MFA](https://www.cisa.gov/sites/default/files/publications/fact-sheet-implementing-phishing-resistant-mfa-508c.pdf): why one-time codes typed into a fake sign-in page do not stop phishing

## Interview angle

1. Why can't a look-alike site phish a passkey? *Hint:* The browser only offers credentials whose RP ID matches the page's own domain, and the signed data carries the real origin: 0 of 1,180 visitors handed one over. *Follow-up:* What would a subdomain takeover change?
2. Why don't one-time codes stop phishing? *Hint:* The fake page forwards the code to the real site within seconds, while it is still valid: 661 of 727 accounts were still taken over. *Follow-up:* Which second factors do resist it?
3. What must the server verify in a WebAuthn assertion? *Hint:* The challenge it issued, the origin in the client data, the RP ID hash, the signature with the stored public key and the flags. *Follow-up:* Which of these does the browser already guarantee?
4. Why must challenges be single-use and short-lived? *Hint:* Otherwise a captured assertion can be replayed: 200 of 200 accepted with reusable challenges, 0 with single-use 5-minute ones. *Follow-up:* Where do you store challenges in a stateless backend?
5. What do you choose as the RP ID, and what does that choice expose? *Hint:* The registrable domain lets every subdomain use the passkey, a taken-over one too; RP ID `login.example.com` let 0 of 727 phished sign-ins through but redirected all 1,000 real ones. *Follow-up:* How would you handle a rebrand to a new domain?
6. How do you handle account recovery when users sign in with passkeys? *Hint:* Recovery is now the weakest path, so require another passkey or a verified process rather than an emailed link or SMS. *Follow-up:* How do you encourage a second passkey?
7. What does the signature counter detect, and why is it often 0? *Hint:* A cloned device-bound key shows a counter that does not increase; synced passkeys usually report 0, so the check cannot apply to them. *Follow-up:* Should you reject a counter that goes backwards?
8. Should the server accept any subdomain of the RP ID as an origin? *Hint:* No: a taken-over `promo.example.com` got 727 of 727 sign-ins through; a list of every sign-in host let 0 through and refused 0 real ones, while one written before `shop` launched refused 49. *Follow-up:* How do you keep that list in step with deploys?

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
