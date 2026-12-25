# 140 · Post-Quantum Cryptography for Web Apps

> Level: L6 · Part 26 · Builds on: 82, 125

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/140-post-quantum-cryptography-for-web-apps/).
<!-- casebook:end -->

## The problem

The elliptic-curve key agreement that HTTPS has long relied on, X25519 or another curve, can be broken by a large enough quantum computer. Nobody can say when one will exist, but an adversary does not need to wait for it: they can record encrypted traffic now and decrypt it later. Michele Mosca's inequality puts the risk in one line: if the years your data must stay secret plus the years your migration takes exceed the years until such a computer arrives, some of today's data will be read while it still matters.

In the demo, a web app that waits for its CDN and origin to adopt post-quantum defaults leaves 123460 private messages and 35012 health records readable while still secret, averaged over 2,000 guesses at the arrival date. Most of this migration happens below the frontend, in browsers, CDNs and TLS libraries, but frontend architects own three decisions: which hops to upgrade first, what the bigger handshakes cost the pages, and what goes into the session cookie when signatures get large.

## How it works

![Diagram: harvest now decrypt later, then key agreement, then signatures](diagram.svg)

`quantumYears` draws 2,000 arrival dates, at least 8 years away with a long tail; the distribution is an assumption, not a forecast. `exposed` counts records sent over a classical hop that are still secret when the computer arrives. Traffic from browser to CDN is assumed always recordable; traffic from CDN to origin is recorded 20% of the time. Waiting for defaults (the edge in year 3, the origin in year 8) exposed 123460 messages and 35012 health records. Turning on hybrid key agreement at the CDN now cut that by half or more, to 61801 and 14231, because the origin hop stayed classical. Moving the origin hop in year 1 left 3878 and 1706. Encrypting messages and health records in the application with a hybrid scheme left 0 and 0. Session tokens stayed at 0 throughout: they expire long before any arrival date, which is why the long-lived data sets the deadline.

`handshakes` puts a price on it for 100,000 TLS connections. Hybrid X25519MLKEM768 sends an ML-KEM-768 encapsulation key of 1184 bytes and gets back a 1088-byte ciphertext, 2.3 kB in all; Chrome measured a 4% slower handshake, 6.4 ms on average here and 15.9 ms at p95. Post-quantum certificates are the harder half: Cloudflare measured a 15% slower handshake for 9 kB of extra certificate data, and switching every signature to ML-DSA-44 adds 15 kB; the model's 9 kB and 15% gave 11.3 kB and 30.4 ms (75.4 ms at p95). Reusing connections and resuming sessions skips the certificates; with 65% of handshakes resumed, an assumption (Cloudflare sees 27% of QUIC connections resume), the average fell to 5.4 kB and 14.8 ms.

`tokens` looks at the session cookie on every same-site request. An ES256-signed JWT was 524 bytes and 37.2 GB of cookie upload per million page loads, and an attacker with a quantum computer could forge its signature. Re-signing with ML-DSA-44, whose signature is 2420 bytes, made the token 3671 bytes and 256.6 GB. ML-DSA-65's 3309-byte signature pushed it to 4856 bytes, past the 4096 bytes that RFC 6265 asks browsers to support per cookie, so it had to be split across 2 cookies. An opaque session ID of 43 bytes (3.7 GB) or a token with an HMAC-SHA256 tag (481 bytes, 34.2 GB) avoids the problem: symmetric keys of 256 bits are already considered safe against quantum attack.

## The code

- [`CLASSES`, `quantumYears`, `PLANS`, `exposed`, `harvest`](post-quantum-cryptography-for-web-apps.ts): harvest-now-decrypt-later exposure by migration plan
- [`KEM`, `TLS`, `handshakes`](post-quantum-cryptography-for-web-apps.ts): bytes and milliseconds added to handshakes
- [`b64`, `TOKENS`, `tokenBytes`, `tokens`](post-quantum-cryptography-for-web-apps.ts): session token size, cookie count and upload

## Run it

```bash
npx tsx chapters/part-26/140-post-quantum-cryptography-for-web-apps/demo.ts
npx vitest run 140-post-quantum-cryptography-for-web-apps
```

<!-- demo-output:start -->
```text
MODEL: a web app with a CDN in front of its origin, recorded by an adversary who can wait for a quantum computer
[1/3] Harvest now, decrypt later: records still secret when a quantum computer reads them, averaged over 2,000 arrival dates
migration plan                                                    session tokens  order history  private messages  health records
----------------------------------------------------------------  --------------  -------------  ----------------  --------------
wait for defaults (edge in year 3, origin in year 8)              0               7097           123460            35012
hybrid key agreement at the CDN now                               0               7097           61801             14231
plus post-quantum TLS to the origin in year 1                     0               0              3878              1706
plus app-layer hybrid encryption for messages and health records  0               0              0                 0
[2/3] 100,000 TLS connections: what post-quantum costs on the wire
handshake                                     extra kB per connection  extra handshake ms (mean)  extra handshake ms (p95)
--------------------------------------------  -----------------------  -------------------------  ------------------------
X25519 and ECDSA certificates                 0                        0                          0
hybrid X25519MLKEM768                         2.3                      6.4                        15.9
plus ML-DSA certificate chains                11.3                     30.4                       75.4
plus connection reuse and session resumption  5.4                      14.8                       52.1
[3/3] The session token in a cookie, per million page loads
session token                             value bytes  cookies needed  GB uploaded in cookies  forgery safe from quantum attack
----------------------------------------  -----------  --------------  ----------------------  --------------------------------
JWT signed with ES256                     524          1               37.2                    no
JWT signed with ML-DSA-44                 3671         1               256.6                   yes
JWT signed with ML-DSA-65                 4856         2               339.9                   yes
opaque session ID, session on the server  43           1               3.7                     yes
token with an HMAC-SHA256 tag             481          1               34.2                    yes

RESULT: waiting for defaults left 123460 private messages and 35012 health records readable while still secret; hybrid key agreement at the CDN now cut them to 61801 and 14231; post-quantum TLS to the origin in year 1 to 3878 and 1706; app-layer encryption to 0 and 0; session tokens stayed at 0 because they expire long before any arrival date
        hybrid key agreement added 2.3 kB and 6.4 ms per handshake (p95 15.9); post-quantum certificates 11.3 kB and 30.4 ms (p95 75.4); reusing connections cut that to 5.4 kB and 14.8 ms
        an ES256 token was 524 bytes and 37.2 GB of cookies per million page loads; ML-DSA-44 3671 bytes and 256.6 GB; ML-DSA-65 4856 bytes in 2 cookies; an opaque session ID 43 bytes and 3.7 GB; an HMAC token 481 bytes, both safe from quantum forgery
```
<!-- demo-output:end -->

## Trade-offs

Key agreement first, signatures later. Hybrid key agreement is close to a drop-in change at the CDN and in modern browsers; it costs a few kilobytes and a few milliseconds, and some middleboxes that assume the first TLS message fits in one packet break on it. Signatures are much larger and slow the handshake, and the industry is still working on ways to send fewer of them, such as Merkle Tree Certificates, so certificate migration is not yet something a web team can switch on.

App-layer post-quantum encryption protects the data that outlives everything else, but it moves cryptography into your code. A WICG draft adds ML-KEM, hybrid KEMs and ML-DSA to Web Crypto, and Chrome 155 shipped ML-KEM and ML-DSA, but Firefox and Safari have not shipped ML-KEM yet, so for now it means shipping an audited WebAssembly or JavaScript implementation outside Chrome and owning key management (chapter 125). For session tokens, the cheapest answer is not a post-quantum signature at all: an opaque ID or a symmetric MAC is small and already safe, at the cost of a server lookup or a shared key.

**Model limits:** arrival dates are drawn from an assumed distribution; the adversary records every edge connection and 20% of origin traffic; slowdowns are the published 4% and estimated 15% applied to a drawn round-trip time; resumed handshakes skip certificates and keep key shares; claims are a fixed 300 bytes. Encryption at rest, backups and logs are outside the model, and often hold the longest-lived copies.

## How it's done in production

- [NIST: first three post-quantum standards approved](https://csrc.nist.gov/news/2024/postquantum-cryptography-fips-approved): FIPS 203 (ML-KEM), FIPS 204 (ML-DSA) and FIPS 205 (SLH-DSA), August 2024
- [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) and [FIPS 204](https://csrc.nist.gov/pubs/fips/204/final): key, ciphertext and signature sizes used in the demo
- [Cloudflare: state of the post-quantum Internet in 2025](https://blog.cloudflare.com/pq-2025/): over half of human traffic on Cloudflare using hybrid key agreement, Chrome's 4% handshake cost, the 15% slowdown for 9 kB of extra certificates, and middlebox ossification
- [NIST IR 8547: transition to post-quantum cryptography standards](https://csrc.nist.gov/pubs/ir/8547/final): the government's plan for retiring quantum-vulnerable algorithms
- [Mosca: Cybersecurity in an era with quantum computers](https://eprint.iacr.org/2015/1075): the shelf-life plus migration-time inequality
- [RFC 6265](https://www.rfc-editor.org/rfc/rfc6265.html): at least 4096 bytes per cookie, counting name, value and attributes
- [WICG: modern algorithms in the Web Cryptography API](https://wicg.github.io/webcrypto-modern-algos/): the draft that would bring ML-KEM and ML-DSA to Web Crypto

## Interview angle

1. Why worry about quantum computers before one exists? *Hint:* Traffic recorded now can be decrypted later; waiting for defaults left 123460 messages and 35012 health records readable while still secret. *Follow-up:* Which of your data has the longest shelf life?
2. State Mosca's inequality and apply it. *Hint:* Shelf life plus migration time greater than time to a quantum computer means risk; session tokens stayed at 0 because they expire within a day. *Follow-up:* How would you estimate your migration time?
3. Where would you start the migration for a web app behind a CDN? *Hint:* Hybrid key agreement at the edge, then the origin hop: 61801 messages exposed with the edge alone, 3878 once the origin moved in year 1. *Follow-up:* Which other hops carry the same data?
4. What does hybrid X25519MLKEM768 cost? *Hint:* About 2.3 kB per handshake and a 4% slower handshake, 6.4 ms mean here, plus breakage on middleboxes that expect a one-packet ClientHello. *Follow-up:* How would you roll it out safely?
5. Why are post-quantum signatures harder than key agreement? *Hint:* Signatures and keys are kilobytes; Cloudflare measured about 15% slower handshakes for 9 kB more certificate data, 30.4 ms here, and fewer signatures need new designs such as Merkle Tree Certificates. *Follow-up:* What does connection reuse buy you?
6. Your session is a JWT in a cookie. What happens when you switch it to ML-DSA? *Hint:* ML-DSA-44 makes it 3671 bytes and 256.6 GB of uploads per million page loads; ML-DSA-65 exceeds the 4096-byte cookie and needs 2 cookies. *Follow-up:* What would you use instead?
7. How does a quantum computer change the safety of AES and HMAC in your app? *Hint:* Much less: 256-bit keys remain safe, so an HMAC-tagged token or AES-GCM data stays sound. *Follow-up:* Where in your system is public-key crypto doing a job a symmetric key could do?
8. When would you add app-layer post-quantum encryption in the browser? *Hint:* For data whose secrecy outlives the transport migration, such as messages and health records, which it brought to 0; it means shipping your own implementation until every browser's Web Crypto has ML-KEM, which Chrome added in 155. *Follow-up:* How do you keep it crypto-agile?

## Red flags

- No inventory of where public-key cryptography is used, or of each dataset's shelf life
- Post-quantum TLS at the edge with a classical hop behind it treated as done
- Large signed tokens in cookies sent on every request
- Post-quantum certificates enabled without measuring handshake time and failures
- A custom post-quantum scheme instead of a hybrid with a classical algorithm
- Long-lived backups and logs encrypted with keys nobody plans to rotate

## Challenges

1. **`moscaAtRisk`**: given kinds of data with a shelf life in years, a migration time and the years until a quantum computer, return the kinds at risk with their gap (shelf life plus migration minus arrival), largest gap first and ties by name. A gap of zero is safe.
2. **`chunkCookie` and `joinCookies`**: keep a value whose `name=value` fits the limit, otherwise split it into `name.0`, `name.1` and so on, filling each up to the limit (longer indices leave less room), and throw an error mentioning the limit when a chunk cannot hold even one character. Join prefers a whole cookie, reads chunks from 0 upward, and returns undefined when there are none or when a later chunk exists past a gap.

```bash
npx vitest run --config vitest.challenges.config.ts 140-post-quantum-cryptography-for-web-apps
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-26/140-post-quantum-cryptography-for-web-apps).

## Go further

- [Chapter 82](../../part-18/82-http-transport-and-prioritization/) (HTTP transport and prioritization): connection reuse that hides handshake cost
- [Chapter 125](../../part-24/125-end-to-end-encryption-in-web-apps/) (end-to-end encryption in web apps): where app-layer hybrid encryption would live
- [Chapter 131](../../part-25/131-session-theft-and-device-bound-sessions/) (session theft and device-bound sessions): what else the session cookie has to carry
- [Chapter 136](../136-threat-modeling-a-frontend/) (threat modeling a frontend): ranking this work against the rest of the risk list
- [Chapter 141](../141-security-headers-as-code/) (security headers as code): another cross-cutting migration that needs an inventory first
