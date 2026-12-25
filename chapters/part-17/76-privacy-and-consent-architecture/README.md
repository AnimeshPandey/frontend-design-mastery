# 76 · Privacy and Consent Architecture

> Level: L5 · Part 17 · Builds on: 74

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/76-privacy-and-consent-architecture/).
<!-- casebook:end -->

## The problem

A shop page loads ten scripts: three it needs to work and seven optional ones for analytics, personalization and marketing. A consent banner asks visitors what they allow, but the page loads every script in the document head as before, so all 7 optional scripts run and set 8 cookies before anyone has answered. Across 10,000 first visits, a script the visitor refused runs on 5,460 of them. Fixing the page is not enough either: embedded video, map, reviews and share frames come from other sites, cannot read the top page's consent cookie, and track 21,840 times for the visitors who refused marketing.

## How it works

![Diagram: consent store, then gated loader, then frames and embeds](diagram.svg)

`SCRIPTS` lists each script with its category and the cookies it sets. `choose` draws a visitor's answer: 45% accept everything, 35% reject, 10% accept analytics only, and 10% ignore the banner, which counts as no consent. `visit` applies a loading policy. Loading everything runs 7 of 7 optional scripts before the choice. Holding back only marketing tags, a half-measure some tag manager setups use, still runs 4 and sets 5 cookies before the choice. A consent-gated loader with a default of deny runs only the necessary scripts until a category is granted: 0 before the choice and 0 refused scripts on any visit.

`frames` asks how six cross-origin frames learn the choice. A consent cookie on the top page reaches none of the four optional frames, so for the 5,460 visitors who refused marketing they track 21,840 times. Sending the choice to each frame with `postMessage` works only for the 2 vendors that listen for it: 10,920. A click-to-load placeholder, which shows a still image and loads the real embed only after consent or a click, keeps all 4 quiet: 0.

**Returning visitors.** The third comparison asks where the choice is kept so that a visitor who comes back is not asked every time. `returners` draws 1,000 visitors over a year, 55,359 visits in all, a third each coming back every 3, 10 or 30 days on average, and 304 of them in a browser that deletes script-written storage after 7 days without interaction. Safari does this: its tracking prevention deletes cookies created in JavaScript and all other script-writeable storage, `localStorage` included, after 7 days with no click, tap or key press on the site ([WebKit](https://webkit.org/tracking-prevention/)). The site asks again after 6 months. That is the model's own policy: the GDPR sets no time limit on consent, and the EDPB recommends refreshing it at appropriate intervals ([guidelines 05/2020, paragraphs 110-111](https://www.edpb.europa.eu/documents/guideline/guidelines-052020-on-consent-under-regulation-2016679_en)). `remember` counts banners and the visits that run optional scripts on a choice older than that. Storing nothing showed the banner 53.7 to 56.1 times a year. `localStorage` has no expiry time ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage)), so in other browsers the banner showed once and the choice was never refreshed: optional scripts ran on 11,015 visits with a choice over 6 months old. A cookie set by script with a 6-month `Max-Age` fixed that, but in the capped browser both script-written stores were deleted between visits, and those visitors saw the banner 14.5 times a year. A cookie that the site's own server sets when the visitor answers is not script-written, so it lasted the full 6 months everywhere: 2.2 banners a year in every browser and no stale choices.

## The code

- [`SCRIPTS`, `choose`, `campaign`](privacy-and-consent-architecture.ts): the scripts, their cookies and visitors' choices
- [`visit`](privacy-and-consent-architecture.ts): what runs before and after the choice under three loading policies
- [`FRAMES`, `frames`](privacy-and-consent-architecture.ts): how cross-origin embeds learn the choice
- [`CONSENT_STORES`, `returners`, `remember`](privacy-and-consent-architecture.ts): where a returning visitor's choice is kept, and how often they are asked again

## Run it

```bash
npx tsx chapters/part-17/76-privacy-and-consent-architecture/demo.ts
npx vitest run 76-privacy-and-consent-architecture
```

<!-- demo-output:start -->
```text
MODEL: 10000 first visits to a page with 10 scripts (7 optional); 45% accept all, 35% reject, 10% accept analytics only, 10% ignore the banner
[1/3] Optional scripts that run without consent, by loading policy
loading policy                      optional scripts run before the choice  cookies set before the choice  refused scripts run (all visits)  visits where a refused script ran
----------------------------------  --------------------------------------  -----------------------------  --------------------------------  ---------------------------------
everything on page load             7 of 7                                  8                              36174                             5460
only marketing waits for consent    4 of 7                                  5                              19794                             5460
consent-gated loader, default deny  0 of 7                                  0                              0                                 0
[2/3] Embedded frames from other origins (4 optional of 6), for the 5460 visitors who refused marketing
how frames learn the choice              optional frames that honour it  frame loads tracking without consent
---------------------------------------  ------------------------------  ------------------------------------
consent cookie on the top page only      0 of 4                          21840
consent sent to frames by postMessage    2 of 4                          10920
click-to-load placeholder until consent  4 of 4                          0
[3/3] Remembering the choice: 1000 visitors who return over a year (55359 visits), 304 in a browser that deletes script-written storage after 7 days without interaction; ask again after 6 months
where the choice is stored                 banners a year (capped browser)  banners a year (other browsers)  visits running optional scripts on a choice over 6 months old
-----------------------------------------  -------------------------------  -------------------------------  -------------------------------------------------------------
nothing stored: ask on every visit         53.7                             56.1                             0
localStorage, no expiry                    14.5                             1                                11015
cookie set by script, 6-month Max-Age      14.5                             2.2                              0
cookie set by the server, 6-month Max-Age  2.2                              2.2                              0

RESULT: optional scripts that run before the visitor chooses: 7 of 7 loading everything, 4 when only marketing waits, 0 with a default-deny loader; refused scripts run on 5460, 5460 and 0 of 10000 visits.
        for 5460 visitors who refused marketing, embedded frames track without consent 21840 times with a top-page cookie, 10920 with postMessage, 0 behind click-to-load placeholders.
        returning visitors in a capped browser see the banner 14.5 times a year with localStorage or a script cookie, 2.2 with a server-set cookie; localStorage with no expiry ran optional scripts on 11015 visits with a choice over 6 months old.
```
<!-- demo-output:end -->

## Trade-offs

A default-deny loader means analytics see only consenting visitors, so dashboards undercount and their numbers shift when the banner changes; modelled or cookieless measurement fills part of the gap, though in the EU cookieless tracking can still need consent. Click-to-load placeholders cost a click and a slower first play for video and maps, and need careful design so they do not look broken. The consent state must be one source of truth that every loader, frame and server-side tag reads, including Global Privacy Control signals, or the categories drift apart. Withdrawal is harder than consent: a script already running cannot be unloaded, so withdrawing consent deletes the cookies it set and asks for a reload. Consent tooling bought from a vendor still needs an audit of what actually loads, because vendors can change their tags without the configuration changing.

For returning visitors, keep the choice in a first-party cookie that your own server sets when the visitor answers, with a lifetime counted from that answer, not renewed on each visit. Script-written storage is the trap: in the capped browser, as in Safari, its visitors were asked 14.5 times a year instead of 2.2, and under default deny every extra banner holds back the analytics they had accepted until they answer again. Storage that never expires is the opposite mistake: the banner disappears and the choice is never refreshed. Make the cookie readable by the loader, or have the server render the choice into the page, and ask again sooner when the vendors or purposes change. Set it from the site's own servers, not a vendor host behind a CNAME: WebKit caps cookies set through a third-party CNAME or IP address to 7 days as well.

**Model limits:** choices are independent per visit with fixed shares, every script sets its cookies on load, frames either listen for consent or ignore it entirely, and the first two comparisons have no returning visitors with stored consent. The returning-visitor comparison assumes the 30% share of capped browsers and the visit gaps, a click or tap on every visit, the 7-day cap counted in calendar days, a visitor who answers every banner the same way, and no cleared cookies, private windows or second devices. Legal requirements differ by jurisdiction; this chapter models the engineering, not the law.

## How it's done in production

- [EDPB guidelines 05/2020 on consent](https://www.edpb.europa.eu/documents/guideline/guidelines-052020-on-consent-under-regulation-2016679_en): what valid consent requires in the EU, including that silence is not consent and withdrawing must be as easy as giving it
- [Global Privacy Control](https://globalprivacycontrol.org/) and [MDN: `navigator.globalPrivacyControl`](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/globalPrivacyControl): a browser signal that opts out of sale and sharing
- [IAB Europe Transparency and Consent Framework](https://iabeurope.eu/transparency-consent-framework/): how ad tech passes consent between vendors and frames
- [Google tag platform: consent](https://developers.google.com/tag-platform/security/guides/consent): consent states that tags read before setting cookies
- [MDN: third-party cookies](https://developer.mozilla.org/en-US/docs/Web/Privacy/Guides/Third-party_cookies), [Storage Access API](https://developer.mozilla.org/en-US/docs/Web/API/Storage_Access_API) and [CHIPS](https://web.dev/articles/partitioned-cookies): what embedded frames can store as some browsers block or partition cross-site cookies by default
- [WebKit tracking prevention](https://webkit.org/tracking-prevention/): cookie lifetime caps and storage partitioning in Safari

## Interview angle

1. How would you make sure no optional script runs before the visitor chooses? *Hint:* Load optional scripts only through a consent-gated loader with a default of deny: 0 of 7 ran early, against 7 of 7 when everything loads on page load. *Follow-up:* Where do tags added through a tag manager fit?
2. Why is gating only marketing tags not enough? *Hint:* Analytics and personalization also set identifiers: 4 optional scripts still ran and 5 cookies were set before the choice. *Follow-up:* Which scripts, if any, can run without consent?
3. How do embedded frames from other sites learn the visitor's choice? *Hint:* They cannot read the top page's cookie; postMessage reaches only vendors that listen (10,920 tracking loads left), placeholders keep all 4 quiet. *Follow-up:* How do you verify a vendor honours the message?
4. What happens when a visitor withdraws consent? *Hint:* Delete the cookies that category set and reload, because a script that already ran cannot be unloaded. *Follow-up:* How do you show the visitor it worked?
5. How should the front end treat Global Privacy Control? *Hint:* Read the browser signal and treat sale or sharing categories as refused, whatever the banner default says. *Follow-up:* What if the visitor later opts in explicitly?
6. How do you keep the consent configuration honest as tags change? *Hint:* Audit what actually loads and what storage exists on a real visit against the declared categories, lifetimes and the consent given, in CI or a scheduled crawl. *Follow-up:* Who fixes a finding?
7. How long should a stored consent choice last? *Hint:* A fixed time counted from the answer, then ask again: `localStorage` with no expiry ran optional scripts on 11,015 visits with a choice over 6 months old. *Follow-up:* What should make you ask again sooner?
8. Where should a returning visitor's choice be stored? *Hint:* In a cookie your own server sets when they answer, read by every loader and frame bridge: 2.2 banners a year in every browser, against 14.5 for `localStorage` or a script cookie in a browser that, like Safari, deletes them after 7 days without interaction. *Follow-up:* How does server rendering use that cookie?

## Red flags

- A banner on top of a page that already loaded every tag
- Treating an ignored banner as consent
- Embeds from other origins loaded before consent with no placeholder
- Withdrawal that leaves cookies in place
- Cookie lifetimes of years for analytics or marketing identifiers
- No audit of what actually loads against what was declared

## Challenges

1. **`createConsentLoader`**: load necessary scripts at once and each optional script only when its category is granted, never twice; treat marketing as refused under Global Privacy Control; on withdrawal, return the cookies to delete and whether a reload is needed.
2. **`auditStorage`**: compare the cookies on a page with the declared categories, the lifetime limits and the consent given, and report undeclared cookies, cookies set without consent and lifetimes over the limit.

```bash
npx vitest run --config vitest.challenges.config.ts 76-privacy-and-consent-architecture
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-17/76-privacy-and-consent-architecture).

## Go further

- [Chapter 74](../74-supply-chain-and-third-party-scripts/) (supply chain and third-party scripts): the same third parties, seen as code you run
- [Chapter 36](../../part-10/36-iframe-isolation/) (iframe isolation): the frame boundary that consent has to cross
- [Chapter 52](../../part-14/52-frontend-observability/) (front-end observability): telemetry that keeps working without personal identifiers
- [MDN: `Set-Cookie`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie): `Max-Age`, `Expires` and the attributes an audit checks
