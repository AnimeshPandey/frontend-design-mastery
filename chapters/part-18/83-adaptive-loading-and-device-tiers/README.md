# 83 · Adaptive Loading and Device Tiers

> Level: L5 · Part 18 · Builds on: 17, 20

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/83-adaptive-loading-and-device-tiers/).
<!-- casebook:end -->

## The problem

A product page has an image carousel, a 3D viewer and a chat widget: 2520 KB, 1320 KB of it JavaScript. On the team's laptops and flagship phones it is fine. Real visitors are different: 40% have phones with 2 GB of memory or less and a fifth to a tenth of a laptop's CPU speed, and 30% are on 3G or worse. For them the page takes 16.8 s at the 75th percentile, and on 1 GB phones the 3D viewer runs out of memory and the browser kills the tab. Shipping a lite page to everyone fixes that and takes the full experience away from the people who could have had it.

## How it works

![Diagram: device and network signals, then variant choice, then progressive upgrade](diagram.svg)

`visitors` draws 10,000 visitors from four device tiers (`TIERS`) and three network types (`NETS`). Client hints such as device memory, effective connection type and Save-Data are only sent by Chromium browsers, so 61% of high-tier visitors (many on iPhones) send none, against 10% of very-low-tier ones. `loadMs` charges three round trips, the transfer time and the JavaScript cost scaled by CPU speed; `killed` marks a tab whose page needs more than half the device's memory.

`evaluate` compares five strategies. The full page for everyone loads in 14.7 s at p75 and kills 1009 tabs. The lite page for everyone loads in 2.6 s and gives nobody the full experience. Choosing on client hints works for visitors who send them, but the default for those who do not decides the result: defaulting to full gives 53% the full experience and still kills 104 tabs, because some hintless visitors are on cheap phones; defaulting to lite kills none but gives only 22% the full experience, because most hintless visitors are on high- and mid-tier devices that could have had it. `decide` with "lite first, upgrade after measuring" serves the lite page to everyone, times how long its own JavaScript took and how fast it downloaded, and loads the rich parts only when both were fast and Save-Data is off: 2.6 s at p75, 0 tabs killed and 40% the full experience, at 1282 KB a visit on average.

**Returning visitors.** Lite first pays for its measurement on every visit, so the third comparison asks whether a cookie can skip it next time. `laterNets` brings the same 10,000 visitors back for five visits each and draws every visit's network afresh, because a phone moves between networks while its CPU, memory and Save-Data setting stay put (the model's assumption). `revisitRun` compares measuring on every visit; keeping the first visit's verdict in a cookie and serving the full or lite page straight from it; and keeping only the device half of the verdict, reading the network from the [`ECT`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/ECT) client hint on each visit and falling back to lite first where the hint is missing. All three give 40% of visits the full experience. Keeping the first verdict saves 66 KB a visit, but it sent 4825 full pages to visitors now on 3G or 2G, taking the p75 load on those networks from 3.1 s to 15.1 s, and kept 4850 visits by capable devices on 4G on the lite page because their first visit was on a slow network. Keeping only the device verdict made neither mistake and saved 36 KB a visit, but a visitor it sends the full page to waits for all of it: the p75 load on 4G, which is the first page and not the upgrade, went from 0.7 s to 2.7 s.

## The code

- [`TIERS`, `NETS`, `VARIANTS`](adaptive-loading-and-device-tiers.ts): device tiers, networks and the two versions of the page
- [`visitors`](adaptive-loading-and-device-tiers.ts): a visitor population, with client hints missing on some browsers
- [`loadMs`, `killed`](adaptive-loading-and-device-tiers.ts): load time and memory kills per visitor
- [`decide`, `evaluate`](adaptive-loading-and-device-tiers.ts): five strategies and their p75 load, kills and full-experience share
- [`laterNets`, `revisitRun`](adaptive-loading-and-device-tiers.ts): returning visitors on a new network each visit, and three ways to remember the verdict

## Run it

```bash
npx tsx chapters/part-18/83-adaptive-loading-and-device-tiers/demo.ts
npx vitest run 83-adaptive-loading-and-device-tiers
```

<!-- demo-output:start -->
```text
MODEL: 10000 visitors to a product page with a carousel, a 3D viewer and chat (2520 KB, 1320 KB of it JavaScript) or a lite version (320 KB)
[1/3] Who visits
device tier  share of visitors  relative CPU speed  memory  of which send no client hints
-----------  -----------------  ------------------  ------  -----------------------------
high         24%                1                   8 GB    61%
mid          36%                0.45                4 GB    31%
low          30%                0.2                 2 GB    15%
very low     10%                0.1                 1 GB    10%
[2/3] Five ways to serve them
strategy                             p75 load  p75 load, low and very low tiers  tabs killed for memory  got the full experience  mean transfer
-----------------------------------  --------  --------------------------------  ----------------------  -----------------------  -------------
full page for everyone               14.7 s    16.8 s                            1009                    100%                     2520 KB
lite page for everyone               2.6 s     2.8 s                             0                       0%                       320 KB
client hints; no hints means full    3.4 s     2.8 s                             104                     53%                      1493 KB
client hints; no hints means lite    2.8 s     2.8 s                             0                       22%                      804 KB
lite first, upgrade after measuring  2.6 s     2.8 s                             0                       40%                      1282 KB
[3/3] Remembering the verdict: the same visitors come back for 5 visits each (50000 visits), on a network drawn afresh every visit
returning visitors                                  got the full experience  full page sent on 3G or 2G  capable device on 4G kept lite  p75 load on 4G  p75 load on 3G or 2G  mean transfer
--------------------------------------------------  -----------------------  --------------------------  ------------------------------  --------------  --------------------  -------------
measure on every visit                              40%                      0                           0                               0.7 s           3.1 s                 1284 KB
keep the first visit's verdict in a cookie          40%                      4825                        4850                            2.7 s           15.1 s                1218 KB
keep the device verdict, read the network from ECT  40%                      0                           0                               2.7 s           3.1 s                 1248 KB

RESULT: p75 load 14.7 s with the full page for everyone (1009 tabs killed for memory) against 2.6 s with the lite page; client hints reach 3.4 s but still kill 104 tabs when missing hints mean full, or give only 22% the full experience when they mean lite.
        lite first and upgrading after measuring loads in 2.6 s at p75, kills 0 tabs and gives 40% the full experience.
        over 5 visits, a cookie with the first verdict saves 66 KB a visit but sends 4825 full pages to 3G or 2G (p75 there 15.1 s, not 3.1 s) and keeps 4850 capable visits lite; keeping only the device verdict makes no mistakes and saves 36 KB, but the 4G p75 goes from 0.7 s to 2.7 s.
```
<!-- demo-output:end -->

## Trade-offs

Adapting at the server with client hints decides before any bytes are sent, but the hints are missing on some browsers and coarse on others (device memory is rounded to a power of two and capped at 8 GB on Android, 32 GB on desktop). Device memory and connection type arrive only after an `Accept-CH` response asks for them, so the very first request goes without them, and every response that varies on them needs a `Vary` header, which splits the cache (chapter 81). Measuring on the device works in every browser and measures what actually matters, but it costs a lite page first and a second download for upgraded visitors, and a measurement taken during a busy moment can be wrong. A lite default protects the weakest devices; the cost is engineering time to build and test two experiences, and the risk that the lite version stops getting attention and becomes second-class. Save-Data is the user's explicit choice and should always win.

Remembering the verdict buys little here, because the lite page is cheap: 66 KB a visit at most. What it risks depends on what is kept. The device does not change between visits, so a device verdict stays right; the network does, so a kept network verdict goes stale both ways, sending the full page to 3G and holding capable devices back on 4G. Measure on every visit. If you keep anything, keep only the device verdict, and skip the lite page with it only where a 2.7 s first load on 4G is acceptable. A page chosen from a cookie also needs `Cookie` in its `Vary` header, and [`Vary` expands the cache key](https://www.rfc-editor.org/rfc/rfc9110.html#section-12.5.5), so it splits the cache just as client hints do.

**Model limits:** each tier has one CPU speed and memory size, networks have fixed bandwidth and round trips, JavaScript cost is linear in size, a tab is killed exactly when the page needs more than half the device's memory, measurements are exact, and the upgrade never competes with the user's first interaction; returning visitors keep their device and Save-Data setting, each visit's network is drawn independently (if it repeated from visit to visit, a kept verdict would be wrong less often than here), the `ECT` hint reports the network exactly, and a cookie is never cleared.

## How it's done in production

- [web.dev: adaptive loading](https://web.dev/articles/adaptive-loading-cds-2019) and [React adaptive hooks](https://github.com/GoogleChromeLabs/react-adaptive-hooks): serving different experiences by device and network
- [MDN: `navigator.deviceMemory`](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/deviceMemory), [`hardwareConcurrency`](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/hardwareConcurrency) and [`effectiveType`](https://developer.mozilla.org/en-US/docs/Web/API/NetworkInformation/effectiveType): the signals and which browsers expose them
- [MDN: HTTP client hints](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Client_hints) and [`Save-Data`](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Save-Data): the same signals as request headers
- [MDN: `prefers-reduced-data`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-data): the proposed CSS media feature for data saving, not yet supported by any browser
- [MDN: Compute Pressure API](https://developer.mozilla.org/en-US/docs/Web/API/Compute_Pressure_API): reacting to CPU pressure while the page runs
- [Alex Russell: the performance inequality gap](https://infrequently.org/2024/01/performance-inequality-gap-2024/): what devices and networks real users have

## Interview angle

1. Why does a page that is fast on the team's phones take 16.8 s for many real users? *Hint:* 40% of visitors have phones with 2 GB or less at a fifth to a tenth of the CPU speed, and 30% are on 3G or worse, so 1320 KB of JavaScript costs seconds. *Follow-up:* How would you find out what devices your users have?
2. What goes wrong when you adapt on client hints alone? *Hint:* Hints are missing on Safari and Firefox, so the default decides: full kills 104 tabs, lite gives only 22% the full experience. *Follow-up:* Why are hintless visitors mostly on fast devices here?
3. How does "lite first, upgrade after measuring" work, and what does it cost? *Hint:* Serve the lite page, time its JavaScript and download, then load rich parts only when both are fast: 0 kills and 40% full, for 1282 KB on average. *Follow-up:* How do you stop the upgrade from hurting the first interaction?
4. Can you skip the lite page for returning visitors by keeping the verdict in a cookie? *Hint:* Keeping the first visit's verdict saved 66 KB a visit but sent 4825 full pages to 3G or 2G (p75 there 15.1 s, not 3.1 s) and kept 4850 capable visits on 4G lite. *Follow-up:* Why does a stale verdict go wrong in both directions?
5. What is safe to remember about a visitor between visits? *Hint:* The device, not the network: keeping only the device verdict and reading `ECT` on each visit made no mistakes and saved 36 KB, but serving the full page straight away moved the 4G p75 from 0.7 s to 2.7 s. *Follow-up:* How would you use a remembered device verdict without delaying the first page?
6. Why is `hardwareConcurrency` a poor signal for device tier? *Hint:* Cheap phones often report 8 cores with a fraction of a flagship's speed, so core count does not separate the low tier from the high. *Follow-up:* Which signal would you trust more?
7. How should Save-Data affect a page? *Hint:* It is the user's explicit choice, so it should always win: no autoplay video, no prefetch, smaller images, and no upgrade. *Follow-up:* How do you test the Save-Data experience?
8. How would you report web vitals so the low tier is not hidden? *Hint:* Segment p75 by device class and network as well as overall, because when most visitors are on fast devices the overall number hides the slow tiers. *Follow-up:* How would you set budgets per segment?

## Red flags

- Testing only on flagship phones and fast Wi-Fi
- Treating missing client hints as "high-end device"
- Using core count or user-agent strings to decide device tier
- Ignoring Save-Data (and `prefers-reduced-data`, once browsers support it)
- Adapting without measuring the outcome per device segment

## Challenges

1. **`chooseVariant`**: choose the full or lite page from request headers: Save-Data first, then device memory of 2 GB or less (either header name), then a 3G or slower connection, with header names case-insensitive and the `Vary` header a cache needs.
2. **`createQualityGovernor`**: step a heavy feature's quality down after a run of janky frames and back up after a longer run of smooth ones, doubling the calm period needed after every drop so it does not oscillate.

```bash
npx vitest run --config vitest.challenges.config.ts 83-adaptive-loading-and-device-tiers
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-18/83-adaptive-loading-and-device-tiers).

## Go further

- [Chapter 17](../../part-04/17-code-splitting/) (code splitting): loading the rich parts only when they are wanted
- [Chapter 20](../../part-04/20-web-vitals/) (web vitals): measuring p75 by segment
- [Chapter 80](../80-prefetch-prerender-and-bfcache/) (prefetch, prerender and the back/forward cache): turning speculation down on slow networks
- [web.dev: Interaction to Next Paint](https://web.dev/articles/inp): where heavy JavaScript on slow devices shows up
