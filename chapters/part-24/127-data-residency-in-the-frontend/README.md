# 127 · Data Residency in the Frontend

> Level: L6 · Part 24 · Builds on: 52, 76, 81, 97

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/127-data-residency-in-the-frontend/). Bug cases on this topic: [Cache-Control on Static Assets](https://frontendcasebook.com/cache-control-static/).
<!-- casebook:end -->

## The problem

A SaaS company sells EU data residency to its European customers. The backend team moves every EU tenant's database, files and backups to Frankfurt, and the contract says personal data stays in the EU. Then a customer's security team opens the browser's network panel on a normal workday. Error reports go to a US ingestion host with users' email addresses in their messages. Session replay sends recordings of typed text to a vendor with no EU region. The sign-in page on `app.example.com` posts every email to a US lookup service. Employees working from New York get their pages decrypted and cached at a New York edge location.

Residency promises are often made by backend teams and broken by frontends, because the browser sends data straight to third-party services without passing through the backend. The frontend's job is to know every host it sends personal data to, which region each one is in, and what crosses on the way.

## How it works

![Diagram: regional hosts, then first-party collector, then regional edge](diagram.svg)

**Browser telemetry.** `telemetry` follows page views from EU tenants, each sending events to six tools: product analytics, error tracking, session replay, performance monitoring, feature flags and support chat. Each event may carry personal data, such as an email in an error message, an id in a URL, typed text or a user id for flag targeting. Session replay and support chat have no EU region in this model.

- **Every tool on its default US region**: 2,450.8 events with personal data leave the EU per 1,000 page views.
- **The EU region of every tool that has one**: 850.7 per 1,000. Vendors split by region in different ways. Sentry offers US and EU storage, cannot move an existing organization, and may keep account data in the US either way. Datadog runs separate, independent sites such as EU1. Pick the region when the account is created, and read what stays global.
- **Plus scrubbing and masking in the browser before sending**: 41.9 per 1,000. SDK hooks such as Sentry's `beforeSend` let you remove emails, tokens and ids, and replay tools mask inputs. Only 70.1% of error events stay debuggable, because the redacted values were what explained the bug.
- **Plus a first-party EU collector that replaces personal data with tokens**: 8.5 per 1,000, and every error stays debuggable. The browser sends everything to a collector you run in the EU, such as an OpenTelemetry Collector, which swaps personal values for stable tokens and forwards the rest. The same user produces the same token, so errors still group by user.

**The edge.** `edge` follows 100,000 API requests a day from EU tenants' users, 12% of them from people working outside the EU. A CDN decrypts traffic where it terminates TLS, so caching is only half the question (chapter 81).

- **The nearest data centre terminates TLS, caches and runs edge code**: 12,056 personal responses a day are decrypted outside the EU and 4,822 are stored there. API calls from abroad take 94 ms on average.
- **The nearest data centre, but personal responses never cached**: nothing is stored, and all 12,056 are still decrypted outside the EU.
- **TLS, cache and edge code only in EU data centres, for every host**: none decrypted outside. Cloudflare's Regional Services, for example, accept traffic anywhere but decrypt and process it only inside the chosen region. API calls and static assets from abroad both take 140 ms.
- **EU-only processing for API hosts, static assets from the global edge**: the same protection, with assets still at 25 ms. Split hostnames by what they carry; the JavaScript bundle should hold no personal data.

**Sign-in routing.** `routing` follows 10,000 sign-ins a day, 40% of which start on the generic `app.example.com` page from a shared link or the marketing site.

- **One global sign-in page that looks up every email**: all 10,000 emails are processed outside the region.
- **The generic page asks people to choose a region**: no emails leave the region, but 242 first attempts fail when people pick the wrong one, and 62 become support tickets.
- **Regional links everywhere, and the generic page asks for the workspace name and redirects**: 121 failures from people who do not know their workspace name.
- **The same, with a forgotten workspace found by sending the email to each region**: no failures, and 121 emails a day leave the region for a lookup that stores nothing. Write that exception into the contract; it is small and explainable.

Transfers out of the EU are not always unlawful. Since July 2023, an EU adequacy decision has allowed personal data to flow to US companies that take part in the EU-US Data Privacy Framework. But residency is a commercial promise on top of the law, and customers test the promise. Keep a list of every host the frontend calls with its region, and check it in CI by recording a browser session's requests.

## The code

- [`views`, `TELEMETRY`, `telemetry`](data-residency-in-the-frontend.ts): where browser telemetry goes
- [`requests`, `EDGE`, `edge`](data-residency-in-the-frontend.ts): where the edge handles requests
- [`signIns`, `ROUTING`, `routing`](data-residency-in-the-frontend.ts): how the frontend finds the tenant's region

## Run it

```bash
npx tsx chapters/part-24/127-data-residency-in-the-frontend/demo.ts
npx vitest run 127-data-residency-in-the-frontend
```

<!-- demo-output:start -->
```text
MODEL: a SaaS product whose EU tenants have bought EU data residency; the backend already stores their data in the EU
[1/3] page views from EU tenants, each sending events to six browser tools; two tools have no EU region
where browser telemetry goes                                             events with personal data leaving the EU, per 1,000 views  error events still debuggable
-----------------------------------------------------------------------  ---------------------------------------------------------  -----------------------------
every tool on its default US region                                      2450.8                                                     100.0%
the EU region of every tool that has one                                 850.7                                                      100.0%
plus scrubbing and masking in the browser before sending                 41.9                                                       70.1%
plus a first-party EU collector that replaces personal data with tokens  8.5                                                        100.0%
[2/3] 100,000 API requests a day from EU tenants' users; 12% from people working outside the EU
where the edge handles requests                                       personal responses decrypted outside the EU  stored outside the EU  API ms from abroad  static assets ms from abroad
--------------------------------------------------------------------  -------------------------------------------  ---------------------  ------------------  ----------------------------
nearest data centre terminates TLS, caches and runs edge code         12056                                        4822                   94                  25
nearest data centre, but personal responses never cached              12056                                        0                      140                 25
TLS, cache and edge code only in EU data centres, for every host      0                                            0                      140                 140
EU-only processing for API hosts; static assets from the global edge  0                                            0                      140                 25
[3/3] 10,000 sign-ins a day; 40% start on the generic app.example.com page
how the frontend finds the tenant's region                                        emails processed outside the region  failed first attempts  support tickets
--------------------------------------------------------------------------------  -----------------------------------  ---------------------  ---------------
one global sign-in page that looks up every email                                 10000                                0                      0
the generic page asks people to choose a region                                   0                                    242                    62
regional links everywhere; the generic page asks for the workspace and redirects  0                                    121                    25
the same, and a forgotten workspace is found by sending the email to each region  121                                  0                      0

RESULT: with every browser tool on its default region, 2450.8 events per 1,000 views carried personal data out of the EU; EU regions cut that to 850.7; scrubbing in the browser cut it to 41.9 but left 70.1% of errors debuggable; an EU collector that swaps personal data for tokens reached 8.5 with 100.0% debuggable
        terminating TLS at the nearest data centre decrypted 12056 personal responses a day outside the EU and stored 4822; not caching them still decrypted 12056; EU-only processing decrypted none, at 140 ms from abroad against 94, and keeping static assets on the global edge kept them at 25 ms
        a global sign-in page processed all 10000 emails outside the region; asking people to choose a region failed 242 first attempts; regional links with a workspace prompt failed 121, and looking up forgotten workspaces in every region failed none but sent 121 emails outside the region
```
<!-- demo-output:end -->

## Trade-offs

Regional accounts at every vendor multiply dashboards, alert routing and costs, and a vendor may have no EU region, which forces a choice between dropping the tool and routing it through your own collector. Scrubbing in the browser is cheap but loses the details engineers need, and new fields slip past rules written for old ones. A first-party collector adds a service to run and secure in every region, and its token mapping is itself personal data. Regional processing at the edge costs latency for people working abroad, and DDoS protection still sees their encrypted traffic globally. Regional hostnames make links region-specific, so emails, invites and integrations must carry the right host. A tenant that changes region becomes a migration project for every URL it has ever shared.

**Model limits:** every page view sends one event to each tool; the chance of personal data per tool is fixed; scrubbing and the collector miss a fixed share; the collector's tokens keep every error debuggable; 40% of personal responses are cacheable; latency is one number for near and one for the EU; people who forget their workspace always find it by email; vendors' EU regions keep everything in the EU.

## How it's done in production

- [European Commission: EU-US data transfers](https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/eu-us-data-transfers_en) and [adequacy decisions](https://commission.europa.eu/law/law-topic/data-protection/international-dimension-data-protection/adequacy-decisions_en): when data may leave the EU
- [Sentry: data storage location](https://docs.sentry.io/organization/data-storage-location/) and [scrubbing sensitive data](https://docs.sentry.io/platforms/javascript/data-management/sensitive-data/): regional storage, what stays in the US, and `beforeSend`
- [Datadog sites](https://docs.datadoghq.com/getting_started/site/): independent regional sites
- [Cloudflare Regional Services](https://developers.cloudflare.com/data-localization/regional-services/) and [Data Localization Suite](https://developers.cloudflare.com/data-localization/): decrypting and processing only in one region
- [OpenTelemetry Collector](https://opentelemetry.io/docs/collector/): a first-party pipeline that can transform telemetry before export
- [MDN: Cache-Control](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control): `private` and `no-store` for personal responses

## Interview angle

1. Your backend stores EU data in the EU. How can the frontend still break residency? *Hint:* Telemetry, session replay, sign-in lookups and edge decryption: 2,450.8 personal events per 1,000 views with default regions. *Follow-up:* How would you find every host the frontend calls?
2. How do you keep error tracking useful without sending personal data abroad? *Hint:* An EU collector that swaps personal values for stable tokens: 8.5 events per 1,000 and every error debuggable, against 70.1% with browser scrubbing. *Follow-up:* Why is the token mapping itself sensitive?
3. Does not caching personal data at the edge keep it in the region? *Hint:* No: TLS termination decrypts it wherever it lands; 12,056 responses a day were still decrypted abroad. *Follow-up:* What does regional TLS termination cost people working abroad?
4. How would you split hosts for an EU-resident app? *Hint:* Regional processing for API hosts, the global edge for static assets: 25 ms assets and nothing decrypted abroad. *Follow-up:* What must the bundle never contain?
5. How does a generic sign-in page find a tenant's region? *Hint:* Regional links and a workspace prompt, with an email lookup across regions as a documented exception: 0 failures and 121 emails a day. *Follow-up:* What happens to links when a tenant changes region?
6. Is sending EU personal data to a US vendor illegal? *Hint:* Not always: the 2023 adequacy decision covers US companies in the Data Privacy Framework, but a residency contract can promise more. *Follow-up:* Who should decide which promise the product makes?
7. How would you test residency in CI? *Hint:* Record a browser session's requests and check each host against a policy listing its region. *Follow-up:* How would you keep the host list current?
8. What does a vendor's EU region usually leave outside the EU? *Hint:* Sentry, for example, may keep accounts, keys, audit logs and usage data in the US. *Follow-up:* How would you explain that to a customer?

## Red flags

- A residency promise that names only databases and backups
- Session replay with unmasked inputs
- Error messages that contain emails or full URLs
- A global sign-in lookup nobody mentioned in the contract
- Personal API responses with `Cache-Control: public`
- No list of the hosts the frontend calls
- One hostname for EU and US tenants

## Challenges

1. **`redactEvent`**: given a telemetry event (any JSON-like value, possibly with cycles) and `{ dropKeys, queryKeys }`, return a scrubbed deep copy without changing the input. Remove object keys in `dropKeys` (any case). In every string, replace emails with `"[email]"`. In strings that are absolute `http` or `https` URLs, also replace path segments of 3 or more digits, or UUIDs, with `":id"`, and set query parameters named in `queryKeys` to `"[redacted]"`. Replace a repeated reference to an object already being visited with `"[circular]"`.
2. **`checkResidency`**: given recorded requests `{ url, personal }` and a policy `{ region, hosts }`, where `hosts` maps an exact hostname or a `*.suffix` pattern (subdomains only) to a region, return `{ url, reason }` for each failing request in order. An exact host wins over patterns, and the longest matching pattern wins over shorter ones. A host with no match fails with `"unknown host"`; a personal request to a host in another region fails with `"personal data to <region>"`.

```bash
npx vitest run --config vitest.challenges.config.ts 127-data-residency-in-the-frontend
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-24/127-data-residency-in-the-frontend).

## Go further

- [Chapter 52](../../part-14/52-frontend-observability/) (frontend observability): what the browser should report at all
- [Chapter 76](../../part-17/76-privacy-and-consent-architecture/) (privacy and consent architecture): consent before collection
- [Chapter 81](../../part-18/81-cdn-and-edge-architecture/) (CDN and edge architecture): where the edge terminates and caches
- [Chapter 97](../../part-21/97-multi-tenant-saas-frontends/) (multi-tenant SaaS frontends): tenant routing and hostnames
- [Chapter 111](../../part-22/111-the-model-gateway/) (the model gateway): every model call goes through it, so it is where AI features answer the same residency question
