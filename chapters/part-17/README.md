# Part 17: Security, identity and privacy

Chapters 72 to 77. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 72 | [72 · CORS & Preflight](72-cors-and-preflight/) | 1000 calls cost 1839 requests with no preflight cache, 1000 same-origin; reflecting Origin admits 6 of 6 attacker origins. |
| 73 | [73 · OAuth, OIDC & PKCE for SPAs](73-oauth-oidc-pkce-for-spas/) | 97 of 97 intercepted codes redeemed without PKCE, 0 with it; XSS keeps tokens 720.0 h from localStorage, 0.0 h behind a BFF. |
| 74 | [74 · Supply Chain & Third-Party Scripts](74-supply-chain-and-third-party-scripts/) | a malicious version lands in 178 of 200 apps without a lockfile, 0 with a release-age delay; a compromised CDN file runs in 6 of 6 scripts without SRI and 2 with it. |
| 75 | [75 · WebAuthn & Passkeys](75-webauthn-and-passkeys/) | a look-alike page takes 727 accounts with passwords, 661 with one-time codes, 0 with passkeys; 0 of 200 replays accepted. |
| 76 | [76 · Privacy & Consent Architecture](76-privacy-and-consent-architecture/) | 7 of 7 optional scripts run before the choice when loaded eagerly, 0 with a default-deny loader; placeholders stop frame tracking. |
| 77 | [77 · Cross-Origin Isolation](77-cross-origin-isolation/) | COOP + COEP require-corp blocks 4 of 9 embeds and breaks 2 of 2 popup flows, 0 and 0 after fixes; filter 800 ms → 115 ms. |
