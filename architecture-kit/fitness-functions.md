# Fitness-function catalogue

A fitness function is an automated check that tells you an architectural decision still holds. Pick the few that guard your most expensive decisions and run them where they fail fast: on the pull request if you can, in nightly or field monitoring if you must. Thresholds below are examples taken from the chapter demos; set your own from a baseline.

| Concern | Check | Example threshold | Where it runs | Chapter |
|---------|-------|-------------------|---------------|---------|
| Route JavaScript | Bundle size per entry, import graph diff | 170 KB per route | pull request | 17, 64 |
| Barrel imports | Lint ban or bundle diff for one-symbol imports | a barrel cost 480.3 KB against 12.0 KB | pull request | 64 |
| Performance regressions | Median of repeated lab runs with a MAD threshold | 15 runs: 82.4% of 5% regressions caught, 4.1% false alarms | pull request or nightly | 55 |
| Core Web Vitals | Field p75 per route | LCP 2.5 s, INP 200 ms, CLS 0.1 for 7 days | field monitoring | 20 |
| Long tasks | Longest task in an interaction trace | under 50 ms | end-to-end test | 5 |
| Hydration | Mismatch count in server-rendered routes | 0 | end-to-end test | 26 |
| Dependency layers | Imports checked against allowed layers, cycle detection | 0 violations, 0 cycles | pull request | 66 |
| Team boundaries | Cross-team pull-request rate from history | under 15% | monthly report | 86 |
| Build health | CI p50 and p90, remote-cache hit rate | hit rate above 80% | CI metrics | 65 |
| Deploy skew | Old assets retained, version polling | kept for the longest session (8 h), 0 failed navigations | deploy pipeline | 49 |
| Rollouts | Flag ramp with an automatic halt on error rate | worst exposure 992 users instead of 100000 | rollout tooling | 50 |
| Reliability | Multi-window burn-rate alerts on the SLO | fast burn paged 41 minutes into a 20% regression | alerting | 56 |
| Error reporting | Grouping by fingerprint, beacon on page hide | 1000 errors grouped into 3, 0 lost on page hide | client telemetry | 52 |
| Script injection | CSP with reporting, Trusted Types | 0 new script sources without review | field reports | 24 |
| Supply chain | Lockfile, release-age delay, SRI on third-party scripts | 3-day release age: 0 of 200 apps took the bad version | pull request | 74 |
| Consent | Scripts before choice, default-deny loader | 0 optional scripts before consent | end-to-end test | 76 |
| CORS | Attacker origins with credentials | 0 of 6 readable | integration test | 72 |
| Token storage | Tokens reachable from page scripts | 0 | end-to-end test | 23, 73 |
| Back/forward cache | `unload` listeners and other blockers | 0 blockers on main routes | end-to-end test | 80 |
| Theme contrast | Contrast of every text and background token pair | 0 failures | pull request | 41 |
| Style overrides | Library rules inside a cascade layer | 0 overrides that need `!important` | pull request | 70 |
| Accessibility | Keyboard path and focus restore in key flows | focus returns to the trigger | end-to-end test | 21 |
| CDN efficiency | Edge hit rate, origin requests | hit rate above 60% with a normalised key | CDN analytics | 81 |

## Choosing which to run

- Start from the ADRs: each names its fitness function. One that no decision depends on is just a metric.
- Prefer checks that fail a pull request over dashboards nobody opens.
- Give each check an owner and a documented way to change its threshold, so the check stays trusted instead of being disabled.
- Review the list once a quarter. Retire a check when its decision is superseded.
