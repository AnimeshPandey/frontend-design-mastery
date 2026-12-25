# 115 · Recognizing Agent Traffic

> Level: L5 · Part 23 · Builds on: 108, 111, 81

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/115-recognizing-agent-traffic/).
<!-- casebook:end -->

## The problem

A retailer wants shopping agents to use its site and API (chapter 114), and wants scrapers and credential stuffers kept out. Both kinds of traffic arrive as HTTP requests, and the first version told them apart the way many sites do: by the `User-Agent` header, with a list of agent names allowed through bot defenses and given a higher rate limit.

Over 30 days and 100,000 requests, 16% came from declared agents and 14% from bots. 60% of the bots simply sent a known agent's `User-Agent`, and 8,434 bot requests were treated as agents. The agents that run inside the user's own browser send a normal browser `User-Agent`, so 3,963 agent requests were not recognized at all. The rate limit made it worse: a scraper sending 20,000 requests with an agent's `User-Agent` used 5,341 of that agent's hourly quota, and the real agent had 4,406 of its 6,000 normal requests refused.

A header anyone can type proves nothing about who sent it. An agent needs a way to prove which operator it belongs to, and the site needs to decide what to do with that proof.

## How it works

![Diagram: request, then Signature-Agent, then key directory](diagram.svg)

**Let agents sign their requests.** The IETF Web Bot Auth working group's draft (`draft-ietf-webbotauth-httpsig-protocol-01`, 29 October 2026, still an Internet-Draft) uses HTTP Message Signatures (RFC 9421). A signed request carries three headers:

- `Signature-Agent` maps each signature's label to the HTTPS URL where the agent publishes its keys, and that URL is its identifier;
- `Signature-Input` lists what is signed and the parameters: `created`, `expires`, `keyid` and `tag="web-bot-auth"` are required, and the covered components must include `@authority` (or `@target-uri`) and the `signature-agent` member for that label;
- `Signature` carries the signature itself.

The `keyid` is the key's SHA-256 JWK thumbprint (RFC 7638, with RFC 8037 for Ed25519 keys). The directory is a JWK Set served at the `Signature-Agent` URL itself; served at `/.well-known/http-message-signatures-directory`, it also ties the keys to that domain. The verifier fetches the directory, checks the signature, and ends with `verified`, `invalid` or `unverified`. The draft is explicit about its limits: a verified signature proves that a holder of a key the URL publishes signed the request, and says nothing about who operates the agent, whether it is benign or whether the request is authorized. That is policy, and it stays with the site.

`identify` compares four ways of deciding a request is a known agent:

- **the User-Agent string** treats 8,434 bot requests as agents and misses 3,963 agent requests;
- **IP ranges the operators publish**, refreshed daily, stops the spoofers but lets 2,869 bot requests through, from a hosted browser service whose addresses an agent also uses, and misses 3,987 agent requests: in-browser agents and new address ranges not yet on the list;
- **signed requests with the key directory cached for 24 hours** let no bot through, but miss 242 agent requests after operators rotate keys;
- **signed requests that re-fetch the directory when a keyid is unknown** miss 0.

Re-fetching on an unknown keyid opens a door: an attacker sending random keyids could make the verifier fetch the directory on every request. Re-fetch at most once per agent in a short negative-cache period.

**Key rate limits on the verified identity.** `limit` replays one hour at the front door: an agent sends 6,000 requests for 600 users from 8 addresses, one user's runaway task adds 4,000, and a scraper sends 20,000 with the agent's `User-Agent` from 2,000 addresses.

- **Per IP address**: 4,553 of the agent's normal requests are refused, because many users share 8 addresses, and all 20,000 scraper requests are served.
- **Per User-Agent string**: the scraper takes 5,341 of the agent's quota.
- **Per verified agent**, refusing requests that claim to be the agent without a valid signature: no scraper request gets in, but the runaway task takes 3,166 of the quota and 1,166 normal requests are refused.
- **The same, plus a limit per end user of the agent**: the runaway task is held to 500 and no normal request is refused.

The end user's identity is not part of Web Bot Auth. The agent has to send it in a header the signature covers, as a pseudonymous id the site can count but not misuse.

**Keep signatures short-lived, and remember nonces.** `validity` replays 2% of signed requests captured from a shared log. A signature valid for 24 hours lets 152 of 200 replays in; 5 minutes lets 52 in; remembering nonces for the window stops all of them at the cost of 1,000 stored nonces. Going to 30 seconds stores fewer nonces but refuses 257 real requests from agents whose clocks are off, against 141.

## The code

- [`traffic`, `events`, `IDENTIFY`, `identify`](recognizing-agent-traffic.ts): how a site decides a request is a known agent
- [`hour`, `LIMIT`, `limit`](recognizing-agent-traffic.ts): what the rate limit is keyed on
- [`skews`, `replays`, `WINDOW`, `validity`](recognizing-agent-traffic.ts): signature lifetime, nonces and clock skew

## Run it

```bash
npx tsx chapters/part-23/115-recognizing-agent-traffic/demo.ts
npx vitest run 115-recognizing-agent-traffic
```

<!-- demo-output:start -->
```text
MODEL: a retailer's site and API; 4 agent operators each rotate a signing key and add an IP prefix once in the month
[1/3] 100,000 requests over 30 days: 70% people, 16% declared agents (a quarter running in the user's browser), 14% bots (60% claim to be an agent)
how the site decides a request is a known agent              bots treated as a known agent  agent requests not recognized
-----------------------------------------------------------  -----------------------------  -----------------------------
the User-Agent string                                        8,434 of 14,091                3,963 of 15,767
IP ranges the operators publish, refreshed daily             2,869 of 14,091                3,987 of 15,767
signed requests, key directory cached for 24 h               0 of 14,091                    242 of 15,767
signed requests, re-fetch the directory on an unknown keyid  0 of 14,091                    0 of 15,767
[2/3] one hour: an agent sends 6,000 requests for 600 users from 8 IPs, one user's runaway task adds 4,000, a scraper sends 20,000 with the agent's User-Agent from 2,000 IPs
what the rate limit is keyed on                             agent's normal requests refused  runaway task requests served  scraper requests served
----------------------------------------------------------  -------------------------------  ----------------------------  -----------------------
per IP address, 300 an hour                                 4,553                            953                           20,000
per User-Agent string, 8,000 an hour                        4,406                            1,065                         5,341
per verified agent, 8,000 an hour; unsigned claims refused  1,166                            3,166                         0
the same, plus 500 an hour per end user of the agent        0                                500                           0
[3/3] 10,000 signed requests an hour; 2% are captured from a shared log, half replayed within 10 minutes and half within 48 h; 60 s of leeway for clocks running ahead
how long a signature stays valid                replays accepted  real requests refused for clock skew  nonces the verifier keeps
----------------------------------------------  ----------------  ------------------------------------  -------------------------
expires 24 h after created, no nonce check      152 of 200        110                                   0
expires 5 min after created, no nonce check     52 of 200         141                                   0
expires 5 min after created, nonces remembered  0 of 200          141                                   1,000
expires 30 s after created, nonces remembered   0 of 200          257                                   250

RESULT: trusting the User-Agent string treated 8,434 bot requests as agents; published IP ranges cut that to 2,869 (bots on a hosted browser service) but missed 3,987 agent requests; signatures let no bot through, and re-fetching the key directory on an unknown keyid missed 0 instead of 242 after key rotations
        limiting per IP refused 4,553 of the agent's normal requests and served all 20,000 scraper requests; per User-Agent string the scraper took 5,341 of the agent's quota; per verified agent no scraper request got in, and adding a limit per end user cut the runaway task to 500 so 0 normal requests were refused instead of 1,166
        a 24 h signature let 152 of 200 replays in; 5 minutes let 52 in and remembering nonces stopped all of them for 1,000 stored nonces; 30 s refused 257 real requests for clock skew instead of 141
```
<!-- demo-output:end -->

## Trade-offs

Signatures move the cost to the operators: each one has to keep a private key safe, publish a directory, rotate keys and sign its requests, and small agents may not bother. Until most agents sign, a site still needs its existing bot defenses for unsigned traffic, so signing gives known agents a fast path and leaves the other defenses in place. Verifying costs a directory fetch per operator and a signature check per request; caching the directory trades rotation failures against fetches. A long validity window tolerates bad clocks but makes captured signatures worth more; nonces close that gap but the verifier has to store them for the whole window, across every server that can receive the request. Rate limits per end user need the agent to tell you who the user is, which is a privacy decision the agent's operator has to agree to. And none of this says whether you want a given operator at all: the allowlist is a business decision, made per operator, with someone accountable for it.

**Model limits:** request kinds and agent clock offsets are drawn independently; each operator rotates once, signing with the new key as soon as it publishes it, and adds one address range in the month; a cache's age at rotation is uniform; bots never hold an operator's private key; replays come only from captured logs; every signature carries a nonce, which the draft leaves optional, and all servers share one nonce store; the scraper and agent requests arrive evenly mixed through the hour.

## How it's done in production

- [IETF draft: HTTP Message Signatures for automated traffic](https://datatracker.ietf.org/doc/html/draft-ietf-webbotauth-httpsig-protocol) and [the Web Bot Auth working group](https://datatracker.ietf.org/wg/webbotauth/about/): signed agent requests and the key directory
- [Registry and Signature Agent card draft](https://datatracker.ietf.org/doc/draft-meunier-webbotauth-registry/): an individual draft for a card describing an agent's identity, purpose, rate expectations and keys
- [RFC 9421: HTTP Message Signatures](https://www.rfc-editor.org/rfc/rfc9421.html): components, parameters and verification
- [RFC 7638: JWK Thumbprint](https://www.rfc-editor.org/rfc/rfc7638.html) and [RFC 8037](https://www.rfc-editor.org/rfc/rfc8037.html): how `keyid` is computed, including Ed25519
- [Cloudflare: Web Bot Auth](https://developers.cloudflare.com/bots/reference/bot-verification/web-bot-auth/): verifying signed agents at a CDN
- [Google: verifying Googlebot](https://developers.google.com/crawling/docs/crawlers-fetchers/verify-google-requests) and [OpenAI: crawlers and user agents](https://developers.openai.com/api/docs/bots): the reverse DNS and published address approach
- [MDN: 429 Too Many Requests](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Status/429): telling a client when to come back

## Interview angle

1. Why is the User-Agent header not enough to recognize an agent? *Hint:* Anyone can send it: 8,434 bot requests were treated as agents, and in-browser agents send a normal browser string. *Follow-up:* What would you still use the User-Agent for?
2. What is wrong with allowlisting the IP ranges agent operators publish? *Hint:* Shared hosting lets other bots in (2,869 here), and lists lag behind new ranges and miss agents in users' browsers. *Follow-up:* When is an address list still the right tool?
3. What does a Web Bot Auth signature prove, and what does it not? *Hint:* It proves a holder of a key published at the `Signature-Agent` URL signed the request; it says nothing about who runs the agent, its intent or authorization. *Follow-up:* Who decides which operators get through?
4. Which parts of the request must the signature cover? *Hint:* At least `@authority` or `@target-uri`, and the `signature-agent` member, so the signature cannot be moved to another site or another operator. *Follow-up:* When would you also cover the method, path or body?
5. How should a verifier handle key rotation? *Hint:* Re-fetch the directory on an unknown keyid, limited per agent: 0 missed requests against 242 with a 24 hour cache. *Follow-up:* How do you stop random keyids from becoming a fetch flood?
6. What should a rate limit for agents be keyed on? *Hint:* The verified operator, plus the end user it acts for; per IP refused 4,553 real requests and served every scraper request. *Follow-up:* How does the agent tell you who the end user is without exposing them?
7. How long should a signature be valid? *Hint:* Short enough that a captured one is worth little, long enough for real clock skew; nonces close the rest. *Follow-up:* What does a nonce store cost across many servers?
8. A request claims to be a known agent but is not signed. What do you do? *Hint:* Treat the claim as unproven: refuse it, request a signature with `Accept-Signature`, or send it through normal bot defenses. *Follow-up:* What if the operator has not adopted signing yet?

## Red flags

- Allowlisting agents by User-Agent string
- One rate limit bucket shared by everything that claims the same name
- Treating a verified signature as permission to do anything
- Directory caches that never refresh, or refresh on every unknown keyid without a limit
- Signatures valid for a day with no nonce check
- Rate limits per IP for traffic that comes from a few large operators
- No owner for the list of operators the business allows

## Challenges

1. **`checkSignatureInput`**: check the parameters of a request's `Signature-Input` (the cryptographic check is out of scope; `Signature-Agent` comes in the older bare-string form, which the draft still lets verifiers accept). Parse `label=("component" ...);key=value;...` where values are integers or quoted strings; anything else is `malformed`. Then fail, in this order, with `wrong tag` (not `web-bot-auth`), `no signature agent`, `authority not covered` (neither `@authority` nor `@target-uri`), `signature agent not covered`, `missing created or expires`, `window too long` (more than 24 hours), `created in the future` (more than 60 s ahead), `expired`, `unknown key` (the `keyid` is not in the directory for the agent's URL, given without quotes) and `replayed` (the agent and nonce were seen before). On success remember the nonce and return the agent, keyid and label.
2. **`createDirectoryCache`**: a key directory cache with `has(agent, keyid, now)`. Fetch an agent's keys when there is no entry or the entry is `ttl` old. When the keyid is not in the entry, fetch again only if the entry is at least `negativeTtl` old; otherwise answer `false`.

```bash
npx vitest run --config vitest.challenges.config.ts 115-recognizing-agent-traffic
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-23/115-recognizing-agent-traffic).

## Go further

- [Chapter 108](../../part-22/108-apps-that-agents-can-use/) (apps that agents can use): what to offer agents once you know who they are
- [Chapter 111](../../part-22/111-the-model-gateway/) (the model gateway): rate limits and quotas on the other side of the conversation
- [Chapter 81](../../part-18/81-cdn-and-edge-architecture/) (CDN and edge architecture): where verification usually runs
- [Chapter 114](../114-agent-payments-and-mandates/) (agent payments and mandates): what a recognized agent may buy
- [Chapter 74](../../part-17/74-supply-chain-and-third-party-scripts/) (supply chain and third-party scripts): another place where identity is a claim until verified
