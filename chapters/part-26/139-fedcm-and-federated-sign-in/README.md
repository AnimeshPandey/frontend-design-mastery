# 139 · FedCM and Federated Sign-In

> Level: L6 · Part 26 · Builds on: 73, 75, 124

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/139-fedcm-and-federated-sign-in/).
<!-- casebook:end -->

## The problem

"Sign in with" buttons were built on third-party cookies. The identity provider's iframe sat on your page, read its own cookie, and showed the user's name before they clicked. Browsers that block or partition third-party cookies break that button. The same cookie also told the identity provider (IdP) about every page view on every site that embedded the button, whether or not anyone signed in.

In the demo, 100,000 page views carry the button and 5% start a sign-in. With an iframe that needs third-party cookies, 2376 sign-ins cannot work at all, and the IdP sees 34543 page views where nobody signed in. Federated Credential Management (FedCM) is the browser's replacement: the browser itself mediates between your site, the relying party (RP), and the IdP. Picking the method is only the first decision. What your server does with the token, and how it links a federated identity to an existing account, decide whether federation becomes a way into other people's accounts.

## How it works

![Diagram: sign-in method, then token checks, then account linking](diagram.svg)

`visits` draws a browser mix in which 65% of page views support FedCM and 52% still send third-party cookies to the IdP; both shares are assumptions. `signIn` scores five methods. The iframe button completed 2584 sign-ins and left 2376 unable to work. A popup or a full-page redirect worked everywhere, completing 4960, but the redirect cost 9920 full-page navigations, each one leaving your single-page app and rebuilding it on return. FedCM alone broke 1743 sign-ins in browsers without it. FedCM with a redirect fallback completed all 4960 with 3486 navigations, and the IdP saw 0 page views without a sign-in. In FedCM the browser fetches the IdP's account list with the IdP's cookies but without your client ID, Origin or Referer, so the IdP can tie the user to your site only after the user has picked an account there, when the browser requests a token.

`check` takes 10,000 sign-in attempts with tokens that should fail: forged, issued to another site, replayed, expired, and login CSRF, where an attacker's own valid token is pushed into the victim's browser. Decoding the token in the browser and trusting it let 8521 accounts be taken over. Verifying the signature and expiry on the server cut that to 4535. Requiring an exact `iss` and an `aud` that names your client cut it to 2005, the replays, and still signed 1479 victims into the attacker's account. A one-time nonce tied to the browser session that started the sign-in stopped both: 0 and 0.

`linkPolicy` handles the first federated sign-in whose email matches an existing password account: 20,000 owners and 100 attackers who registered the victim's email at an IdP first. OpenID Connect says only `iss` and `sub` together identify a user, and issuers may reuse an email address. Linking whenever the email matched handed over all 100 accounts. Linking when the IdP said `email_verified` handed over 25, since some IdPs set it for domains they do not control. Linking only when an IdP trusted for that email domain verified it handed over 4, through recycled addresses, and asked 3277 owners to sign in to link, of whom 329 gave up and created duplicate accounts. Always asking for proof stopped every takeover and cost 20000 prompts and 1990 duplicates.

## The code

- [`visits`, `METHODS`, `signIn`, `methods`](fedcm-and-federated-sign-in.ts): which sign-in methods work, and what the IdP sees
- [`attacks`, `CHECKS`, `check`](fedcm-and-federated-sign-in.ts): bad tokens accepted, by what the server checks
- [`claims`, `LINKS`, `linkPolicy`](fedcm-and-federated-sign-in.ts): takeovers, prompts and duplicates, by account-linking rule

## Run it

```bash
npx tsx chapters/part-26/139-fedcm-and-federated-sign-in/demo.ts
npx vitest run 139-fedcm-and-federated-sign-in
```

<!-- demo-output:start -->
```text
MODEL: a site that offers 'Sign in with' one identity provider, across browsers with and without third-party cookies
[1/3] 100,000 page views carry the sign-in button; 5% start a sign-in
sign-in method                                           sign-ins completed  sign-ins that cannot work  full-page navigations  page views the IdP saw with no sign-in
-------------------------------------------------------  ------------------  -------------------------  ---------------------  --------------------------------------
an IdP iframe button that relies on third-party cookies  2584                2376                       0                      34543
a popup to the IdP                                       4960                0                          0                      0
a full-page redirect                                     4960                0                          9920                   0
FedCM only                                               3217                1743                       0                      0
FedCM, with a redirect where it is missing               4960                0                          3486                   0
[2/3] 10,000 attempts to sign in with a token that should not work
what the site checks                               accounts taken over  victims signed into the attacker's account
-------------------------------------------------  -------------------  ------------------------------------------
decode the token in the browser and trust it       8521                 1479
verify signature and expiry on the server          4535                 1479
plus exact iss and aud                             2005                 1479
plus a one-time nonce tied to the browser session  0                    0
[3/3] First federated sign-ins whose email matches an existing account: 20,000 owners and 100 attackers
linking rule                                                  accounts taken over  people asked to sign in to link  duplicate accounts
------------------------------------------------------------  -------------------  -------------------------------  ------------------
link automatically when the email matches                     100                  0                                0
link when the IdP says email_verified                         25                   1389                             139
link when an IdP trusted for that email verified it           4                    3277                             329
always make the person sign in to the existing account first  0                    20000                            1990

RESULT: an iframe button that needs third-party cookies left 2376 sign-ins unable to work and let the IdP see 34543 page views with no sign-in; a redirect worked everywhere for 9920 full-page navigations; FedCM alone broke 1743; FedCM with a redirect fallback completed 4960 with 3486 navigations and 0 page views seen
        trusting a decoded token let 8521 accounts be taken over; verifying signature and expiry 4535; adding iss and aud 2005 with 1479 victims signed into an attacker's account; a session-bound nonce 0 and 0
        linking on a matching email gave 100 takeovers; on email_verified 25; on a trusted IdP's verification 4, asking 3277 people to sign in and creating 329 duplicates; always asking 0 takeovers, 20000 prompts and 1990 duplicates
```
<!-- demo-output:end -->

## Trade-offs

FedCM gives a browser-drawn account chooser with no third-party cookies and no full-page navigation, but it is not available everywhere: MDN lists it as limited availability, and Chrome's own guide tells relying parties to keep their existing federated sign-in. So ship it as an upgrade on top of a flow that works everywhere. A popup keeps the page alive but fights popup blockers and is less smooth on phones; a redirect always works and loses in-memory state unless you save it first. FedCM's passive mode can show the chooser on page load, while active mode waits for a click on your button; passive mode raises sign-ins and also interrupts people who came to read.

The token checks cost almost nothing and are not optional; the easiest one to skip is the session-bound nonce, because the happy path works without it. Account linking is a real trade: every rule that avoids prompting owners hands some accounts to attackers, and every prompt loses some owners to duplicate accounts. Keep an allowlist of IdPs trusted for specific email domains, link silently only for those, and offer a merge flow for duplicates.

**Model limits:** browser shares, third-party cookie availability, FedCM support and the share of owners who give up are assumptions; every attack reaches the server; the signature check is perfect; attackers hold verified emails at fixed rates. Real IdPs differ in how they verify email and whether they reuse addresses.

## How it's done in production

- [MDN: Federated Credential Management API](https://developer.mozilla.org/en-US/docs/Web/API/FedCM_API): federation without third-party cookies or redirects, the `identity-credentials-get` permissions policy, and the `Set-Login` header for the IdP's login status
- [Chrome: FedCM overview](https://developer.chrome.com/docs/identity/fedcm/overview): passive and active modes, and the advice to keep a non-FedCM fallback
- [Chrome: implement FedCM as an identity provider](https://developer.chrome.com/docs/identity/fedcm/implement/identity-provider): the `/.well-known/web-identity` file, an accounts endpoint fetched without client ID, Origin or Referer, `Sec-Fetch-Dest: webidentity`, and the ID assertion endpoint
- [W3C FedCM specification](https://w3c-fedid.github.io/FedCM/): the browser's role between relying party and IdP
- [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html): ID token validation (`iss`, `aud`, `azp`, `exp`, `iat`, `nonce`) and why only `iss` plus `sub` is a stable identifier
- [RFC 9700, Best Current Practice for OAuth 2.0 Security](https://www.rfc-editor.org/rfc/rfc9700.html): CSRF and injection defenses for authorization flows

## Interview angle

1. Why did third-party cookie blocking break "Sign in with" buttons? *Hint:* The IdP's iframe needed its own cookie to know the user; 2376 sign-ins could not work in browsers that block or partition it. *Follow-up:* What did the same cookie let the IdP learn?
2. How does FedCM keep the IdP from learning which sites a user visits? *Hint:* The browser fetches the account list without client ID, Origin or Referer, and only the token request, sent after the user picks an account, ties the user to the site; 0 page views seen without a sign-in. *Follow-up:* What does the IdP still learn?
3. Would you ship FedCM alone? *Hint:* No: it broke 1743 sign-ins in browsers without it; with a redirect fallback all 4960 completed and navigations fell from 9920 to 3486. *Follow-up:* How do you detect support before showing the button?
4. A teammate decodes the ID token in the browser to get the user's email. What is wrong? *Hint:* Nothing checked the signature, issuer or audience; trusting a decoded token let 8521 of 10,000 bad tokens take over accounts. *Follow-up:* Where should the check run?
5. Why does `aud` matter if the signature is valid? *Hint:* A token issued to another site is validly signed; checking `iss` and `aud` cut takeovers from 4535 to 2005. *Follow-up:* When does `azp` matter?
6. What is login CSRF, and what stops it? *Hint:* The attacker's own valid token signs the victim into the attacker's account; 1479 got through until a one-time nonce bound to the browser session stopped all of them. *Follow-up:* Where do you store that nonce in a single-page app?
7. A federated sign-in arrives with an email that matches an existing account. Do you link? *Hint:* Only automatically when an IdP trusted for that domain verified it: 4 takeovers, 3277 prompts and 329 duplicates, against 100 takeovers for matching email alone. *Follow-up:* Why is email not a stable identifier?
8. What do you store to recognize a returning federated user? *Hint:* The pair of `iss` and `sub`; never the email, which issuers may reuse. *Follow-up:* What happens when a user changes their email at the IdP?

## Red flags

- An identity provider iframe as the only sign-in path
- FedCM with no fallback for browsers that lack it
- ID tokens decoded in the browser and trusted
- No `aud` check, or a nonce that is not tied to the session that started the sign-in
- Accounts keyed by email instead of `iss` and `sub`
- Automatic linking on a matching email

## Challenges

1. **`checkIdToken`**: after the signature check, report problems in this order: issuer (exact match), audience (must include your client ID, and any other audience must be trusted), authorized party (`azp`, if present, must be your client ID; this exercise also requires it with several audiences), expired (now at or past `exp` plus skew), issued in the future (`iat` more than skew ahead), too old (`iat` more than `maxAge` ago) and nonce (must equal the one you sent).
2. **`linkAction`**: sign in when an account already holds the token's `iss` and `sub`; otherwise compare the email trimmed and lowercased with existing accounts; link when `email_verified` is true and the issuer is trusted, ask the person to prove ownership when not, and create an account when no email matches.

```bash
npx vitest run --config vitest.challenges.config.ts 139-fedcm-and-federated-sign-in
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-26/139-fedcm-and-federated-sign-in).

## Go further

- [Chapter 73](../../part-17/73-oauth-oidc-pkce-for-spas/) (OAuth, OIDC and PKCE for SPAs): the redirect flow that FedCM falls back to
- [Chapter 75](../../part-17/75-webauthn-and-passkeys/) (WebAuthn and passkeys): proving ownership of the existing account before linking
- [Chapter 120](../../part-24/120-sso-scim-and-deprovisioning/) (SSO, SCIM and deprovisioning): federation for workforce accounts
- [Chapter 124](../../part-24/124-embeddable-widgets/) (embeddable widgets): other iframes that lost third-party cookies
- [Chapter 133](../../part-25/133-account-takeover-and-abuse-defense/) (account takeover and abuse defense): credential stuffing and step-up on a new device
