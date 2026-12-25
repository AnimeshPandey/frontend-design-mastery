# 123 · Payment Pages and Script Integrity

> Level: L6 · Part 24 · Builds on: 24, 74

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/123-payment-pages-and-script-integrity/). Bug cases on this topic: [SRI for Third-Party Scripts](https://frontendcasebook.com/subresource-integrity/).
<!-- casebook:end -->

## The problem

An online retailer's checkout page loads twenty scripts: its own bundle, a tag manager, two analytics tools, an A/B testing library, a chat widget, a reviews widget, a fraud check and the payment provider's library. One morning a vendor that the tag manager loads is compromised, and its script starts reading the card number field and sending each keystroke to a look-alike analytics domain. The retailer finds out three weeks later, from its bank, after a pattern of fraud on cards used at its store.

Web skimming of this kind is why PCI DSS 4.0, the card industry's security standard, added two requirements that apply to the browser; the current version, 4.0.1, keeps them. Requirement 6.4.3 asks merchants to authorize every script on a payment page, assure its integrity and keep an inventory that justifies each one. Requirement 11.6.1 asks for a mechanism that alerts staff to unauthorized changes to the page's security-impacting HTTP headers and scripts as the customer's browser receives them, run at least weekly or as often as the merchant's targeted risk analysis sets. Both became mandatory on 31 March 2025. Meeting them is mostly frontend architecture: which scripts are on the page, how they are pinned, where the card is typed, and how the page reports what it sees.

## How it works

![Diagram: payment page, then script inventory, then hosted fields](diagram.svg)

**Protecting the page.** `protect` follows 1,000 checkout pages for a year, each with 100 checkouts a day. Each of 20 third-party scripts is compromised with a 0.4% chance a year and updated in most months; the merchant's own files are altered with a 2% chance. Half the attacks load code from, or send data to, a host the page has never used, and a fifth draw a fake card form over the real one.

- **Scripts load from vendors' URLs and nothing is checked**: skimming code runs 1,954 days per 1,000 pages a year, exposing 195,394 card entries.
- **A Content Security Policy allowlist of script and connect hosts** (chapter 24): 860 days. It stops attacks that need a new host and nothing else, because a compromised script from an allowed vendor is still allowed.
- **Plus Subresource Integrity hashes enforced by `Integrity-Policy`, and a weekly change check**: 10 days, all from the merchant's own pages being altered and found by the weekly check. Every vendor update now changes the script's bytes, so the browser blocks it until someone pins the new hash: 278 script-days broken per page a year.
- **Card fields in the payment provider's iframe, with only the provider's script on the page**: none in this sample. The page's scripts cannot read fields inside a cross-origin iframe, so the only attack left is altered first-party code drawing a fake form, which the weekly check finds.

Subresource Integrity puts a hash in the `integrity` attribute of a `<script>` or `<link>`. The browser uses only the strongest algorithm listed (SHA-256, SHA-384 or SHA-512) and blocks the file if no hash of that algorithm matches. A cross-origin file must be fetched with CORS, so the tag needs `crossorigin` and the server must send `Access-Control-Allow-Origin`. `Integrity-Policy: blocked-destinations=(script)` makes the browser refuse any script without integrity metadata or fetched without CORS, which turns SRI from a habit into a rule; `Integrity-Policy-Report-Only` reports instead of blocking, and `endpoints=(...)` names where reports go. MDN marks the header as Baseline 2026.

Stripe Elements and Adyen's Custom Card Component work the way the last row does: the card inputs are iframes served from the provider's domain, and the merchant's page receives a token or encrypted card data, never the plain number. In January 2025 the PCI Security Standards Council removed 6.4.3 and 11.6.1 from SAQ A, the short self-assessment for merchants who outsource card entry this way, and replaced them with an eligibility criterion: the merchant confirms its site is not susceptible to attacks from scripts that could affect its e-commerce systems. The page that embeds the iframe still has to be protected, by the merchant's own controls or by the provider's solution.

In a single-page app, the payment page is every script the app loaded before the customer reached checkout, because route changes keep them running. Load checkout as its own document, with its own small set of scripts and its own headers, or the inventory is the whole product.

**Noticing changes.** `detect` follows 1,000 skimming incidents. 60% hide from scanners: they check for headless browsers or data-centre addresses and stay quiet. 90% trigger a CSP or integrity violation when they run in a real customer's browser.

- **A scanner fetches the page every week from a data centre**: 598 incidents are never noticed and 48 are noticed within a day; skimming runs 27.6 days on average.
- **The same scan every day**: 588 never noticed, 412 within a day. Scanning more often does not help with skimmers that hide from scanners.
- **Violation reports from customers' browsers**, sent with `report-to` to an endpoint named in `Reporting-Endpoints`: 95 never noticed, 905 within a day, 4.5 days on average.
- **A daily scan plus browser reports**: 58 never noticed and 2.7 days on average.

**Turning enforcement on.** `rollout` follows 1,000 merchants who move from no policy to an enforced one. 5 of their 25 scripts are missing from the inventory, some loaded rarely, and 20% of those are needed to pay (a wallet button, an address lookup). 8% already have a skimmer on the page.

- **Enforce the inventory at once**: 92.7 checkouts per merchant fail before someone adds the missing scripts, and the existing skimmers are blocked.
- **Report-only for 14 days, then allow everything reported**: almost no broken checkouts, but all 85 existing skimmers are reported like any other script and end up on the allowlist.
- **Report-only for 14 days, reviewing each reported script before allowing it**: almost no broken checkouts and no skimmers allowed.
- **Report-only and never enforce**: 365 days unprotected and every skimmer still running.

## The code

- [`pages`, `PROTECT`, `protect`](payment-pages-and-script-integrity.ts): what protects the payment page
- [`incidents`, `DETECT`, `detect`](payment-pages-and-script-integrity.ts): how changes are noticed
- [`merchants`, `ROLLOUT`, `rollout`](payment-pages-and-script-integrity.ts): how enforcement is rolled out

## Run it

```bash
npx tsx chapters/part-24/123-payment-pages-and-script-integrity/demo.ts
npx vitest run 123-payment-pages-and-script-integrity
```

<!-- demo-output:start -->
```text
MODEL: checkout pages of online merchants, under PCI DSS 4.0.1 requirements 6.4.3 (script inventory and integrity) and 11.6.1 (change detection)
[1/3] 1,000 checkout pages for a year, 100 checkouts a day each; each third-party script is compromised with chance 0.4% a year, the merchant's own files with 2%
what protects the payment page                                                   days skimming code ran, per 1,000 pages  cards exposed  script-days broken per page  scripts on the payment page
-------------------------------------------------------------------------------  ---------------------------------------  -------------  ---------------------------  ---------------------------
20 scripts load from vendors' URLs, nothing checked                              1954                                     195394         0                            20
a CSP allowlist of script and connect hosts                                      860                                      85996          0                            20
plus SRI hashes enforced by Integrity-Policy, and a weekly change check          10                                       998            278                          20
card fields in the provider's iframe; only its script on the page; weekly check  0                                        0              0                            1
[2/3] 1,000 skimming incidents; 60% hide from scanners in data centres; 90% trigger a CSP or integrity violation in real browsers
how changes are noticed                                   incidents never noticed  noticed within a day  days skimming ran, average
--------------------------------------------------------  -----------------------  --------------------  --------------------------
a scanner fetches the page every week from a data centre  598                      48                    27.6
the same scan every day                                   588                      412                   26.4
violation reports from customers' browsers (report-to)    95                       905                   4.5
daily scan plus browser reports                           58                       942                   2.7
[3/3] 1,000 merchants turn on enforcement; 5 of 25 scripts are missing from the inventory, 20% of those needed to pay; 8% already have a skimmer
how enforcement is rolled out                                   checkouts broken per merchant  days with nothing enforced  skimmers still running
--------------------------------------------------------------  -----------------------------  --------------------------  ----------------------
enforce the inventory at once                                   92.7                           0                           0
report-only for 14 days, then allow everything reported         0.0                            14                          85
report-only for 14 days, review each script before allowing it  0.0                            14                          0
report-only and never enforce                                   0.0                            365                         85

RESULT: with nothing checked, skimming code ran 1954 days per 1,000 pages a year; a CSP allowlist cut that to 860; SRI with Integrity-Policy and a weekly check cut it to 10 but broke 278 script-days per page as vendors updated; moving card fields into the provider's iframe left 0 with one script on the page
        a weekly scan from a data centre never noticed 598 of 1,000 incidents and a daily scan 588, because skimmers hide from scanners; reports from customers' browsers missed 95, and both together cut the average run from 27.6 days to 2.7
        enforcing the inventory at once broke 92.7 checkouts per merchant; 14 days of report-only cut that to 0.0 but allowing everything reported let 85 skimmers onto the allowlist; reviewing each script kept that at 0, while never enforcing left all 85 running
```
<!-- demo-output:end -->

## Trade-offs

Hosted fields give up some control over the card form's look and behavior, and if the provider's script is one you cannot pin (Stripe updates Stripe.js in place, while Adyen publishes SRI hashes for its files), you trust its supply chain instead of checking it. Pinning vendor scripts with SRI works for versioned files and fails for scripts a vendor updates in place; those either move off the payment page or get served from your own origin after review, which makes you responsible for updating them. Removing marketing tags from checkout costs attribution data, which can be recovered by sending conversions from the server or from the confirmation page. A strict CSP needs nonces or hashes for inline scripts, which affects how the page is rendered and cached. Browser reports arrive in large volumes, include noise from extensions, and must be filtered before they page anyone. A scanner is still useful for headers and for proving the check ran every week, which an assessor will ask for.

**Model limits:** compromises, updates and alterations are independent; an attack that needs a new host is always stopped by CSP; SRI stops every change to a third-party script; a fake form drawn by altered first-party code is the only attack left against hosted fields; the weekly check finds every page change within 7 days; violation reports arrive within an hour; a script missing from the inventory is seen in report-only mode if it loads at least once; every existing skimmer reports like any other script.

## How it's done in production

- [PCI SSC document library](https://www.pcisecuritystandards.org/document_library/): PCI DSS v4.0.1, including requirements 6.4.3 and 11.6.1
- [PCI SSC: updates for SAQ A merchants](https://blog.pcisecuritystandards.org/important-updates-announced-for-merchants-validating-to-self-assessment-questionnaire-a): the January 2025 change to SAQ A eligibility
- [MDN: Integrity-Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Integrity-Policy): requiring integrity metadata for scripts (styles only behind a flag in Firefox), with reporting
- [MDN: Subresource Integrity](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Subresource_Integrity) and [the SRI specification](https://w3c.github.io/webappsec-subresource-integrity/): hashes, the strongest algorithm rule, and CORS
- [Content Security Policy Level 3](https://www.w3.org/TR/CSP3/): allowlists, nonces, hashes and reporting
- [Stripe integration security guide](https://docs.stripe.com/security/guide): the CSP directives Stripe.js and Checkout need
- [Adyen: API only with encrypted card data](https://docs.adyen.com/payment-methods/cards/custom-card-integration/): the Custom Card Component renders card fields in iframes served by Adyen

## Interview angle

1. How would you protect a checkout page from skimming scripts? *Hint:* Card fields in the provider's iframe, few scripts on the page, a CSP, SRI where scripts are stable, and change detection: no skimming days against 1,954. *Follow-up:* What does the merchant's page still control?
2. Why did a CSP allowlist leave so much skimming in place? *Hint:* A compromised script from an allowed vendor still runs and can send data to allowed hosts: 860 days against 1,954. *Follow-up:* How would you narrow the policy further?
3. What does SRI cost on vendor scripts? *Hint:* Every vendor update is blocked until someone pins the new hash: 278 script-days broken per page a year. *Follow-up:* Which scripts would you pin, and which would you move off the page?
4. Why do hosted payment fields help so much? *Hint:* The card is typed into a cross-origin iframe the page's scripts cannot read; only a fake form drawn by altered first-party code is left. *Follow-up:* How would you detect a fake form?
5. How would you meet PCI DSS 11.6.1? *Hint:* Compare headers and scripts as browsers receive them, using reports from real browsers as well as a scanner: 58 incidents missed against 598. *Follow-up:* Why do scanners miss so many?
6. How would you turn on CSP or Integrity-Policy for a live checkout? *Hint:* Report-only first, then review each reported script before allowing it: almost no broken checkouts and no skimmer allowed. *Follow-up:* How long would you stay in report-only?
7. What counts as the payment page in a single-page app? *Hint:* Every script loaded anywhere before checkout is still running when the card form appears. *Follow-up:* How would you isolate checkout?
8. What changed for SAQ A merchants in 2025? *Hint:* 6.4.3 and 11.6.1 left SAQ A, replaced by confirming the site is not susceptible to script attacks. *Follow-up:* Does that mean the embedding page needs no protection?

## Red flags

- A tag manager on the checkout page
- Card fields in the merchant's own DOM
- A CSP with wildcard hosts or `'unsafe-inline'` on the payment page
- Change detection that runs only from a data-centre scanner
- Allowing everything a report-only phase saw
- Checkout as a route inside a single-page app that loads every script in the product
- A script inventory with no owner

## Challenges

1. **`checkIntegrity`**: given a script's bytes (a string or `Uint8Array`) and an `integrity` attribute value, return `"match"`, `"mismatch"` or `"no metadata"` the way browsers do. Split the value on whitespace; each token is `algorithm-base64`, optionally followed by `?options` to ignore. Ignore tokens whose algorithm is not `sha256`, `sha384` or `sha512`; with none left, return `"no metadata"`. Otherwise keep only the tokens of the strongest algorithm present and return `"match"` when one of them equals the base64 digest of the bytes.
2. **`detectChanges`**: compare two snapshots of a payment page `{ headers, scripts }` as a browser received them, where each script is `{ src, integrity? }` or `{ inline }`. Watch `Content-Security-Policy`, its report-only form, `Integrity-Policy`, its report-only form and `Reporting-Endpoints`, with names in any case. Compare CSP values after sorting directives and the sources within each, and other values after collapsing whitespace. Report `{ kind: "header", id, change }` with `"added"`, `"removed"` or `"changed"`; external scripts by `src` with `"added"`, `"removed"` or `"integrity changed"`; and inline scripts by `sha256-` plus the base64 SHA-256 of their trimmed text, with `"added"` or `"removed"`. Sort alerts by kind, then id.

```bash
npx vitest run --config vitest.challenges.config.ts 123-payment-pages-and-script-integrity
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-24/123-payment-pages-and-script-integrity).

## Go further

- [Chapter 24](../../part-05/24-csp-and-trusted-types/) (CSP and Trusted Types): writing a strict policy
- [Chapter 74](../../part-17/74-supply-chain-and-third-party-scripts/) (supply chain and third-party scripts): where compromised scripts come from
- [Chapter 36](../../part-10/36-iframe-isolation/) (iframe isolation): why a cross-origin frame keeps its fields to itself
- [Chapter 114](../../part-23/114-agent-payments-and-mandates/) (agent payments and mandates): paying without a card form at all
- [Chapter 124](../124-embeddable-widgets/) (embeddable widgets): the same problem from the vendor's side
