# Architecture review checklist

Use it before an RFC is approved or a large change starts. A "no" is not a veto. It is a question the author answers in writing: either the risk is accepted, with a reason, or the plan changes. Each question names the chapter whose demo shows what goes wrong.

## Performance

1. What does each affected route ship in JavaScript, and is there a per-route budget checked in CI? (chapters 17, 55, 64)
2. Which element is the LCP on the main routes, and what loads before it? A long request chain can cost more than any optimisation inside it. (chapters 3, 7, 20)
3. Does any interaction run work longer than 50 ms on the main thread, and is that work chunked, moved to a worker or deferred? (chapters 5, 27)
4. How much of the page is hydrated, and could more of it stay static? (chapters 26, 79)
5. Are caching headers, CDN cache keys and invalidation designed, not defaulted? A normalised cache key raised the edge hit rate from 33.8% to 60.4% in chapter 81. (chapters 6, 81)

## Accessibility

6. Can every new flow be completed with the keyboard alone, with focus moved and restored correctly? (chapters 14, 21)
7. Are status changes announced to screen readers through a live region, not only shown? (chapter 21)
8. Do text and interactive tokens meet contrast in every theme, checked in CI? (chapter 41)
9. Does the layout hold under right-to-left scripts and 200% zoom? (chapter 35)
10. Do animations respect reduced-motion settings, and does any motion carry meaning that is lost without it? (chapter 78)

## Security and privacy

11. Where do session credentials live, and what can a script on the page reach after an XSS bug? (chapters 22, 23, 73)
12. Does the change add a third-party script, package or origin? Is it pinned, given SRI, delayed by a release age and covered by CSP? (chapters 24, 74)
13. Which origins can call the API with credentials? Is the allowlist exact, and is `Vary: Origin` sent? (chapter 72)
14. Does any optional script or embed run before consent, and is the default deny? (chapter 76)
15. Does any user-controlled content reach HTML, URLs or an iframe, and is it sanitised at that sink? (chapters 22, 36)

## Reliability

16. What is the SLO for the user journey this touches, and will burn-rate alerts notice a regression? (chapter 56)
17. Can the change roll out behind a flag with a gated ramp, and roll back without a deploy? (chapter 50)
18. What happens to users mid-session during a deploy: are old assets kept for the longest session? (chapter 49)
19. How does the UI behave when a dependency is slow, failing or returns stale data? (chapters 8, 10, 46)
20. Are errors grouped by fingerprint and sent with `sendBeacon` on page hide, so they are not lost? (chapter 52)

## Developer experience and ownership

21. Which team owns each new module, and does the ownership file say so? (chapter 86)
22. Does the change respect the dependency layers, and does CI reject cycles? (chapter 66)
23. What does it do to CI time, and is the build cache still effective? (chapters 65, 85)
24. Are component APIs typed so that invalid states cannot be written, and are breaking changes detected? (chapter 68)
25. Is the decision recorded as an ADR with a fitness function and a revisit trigger? (chapter 84)

## Recording the outcome

For each "no", write one line: accepted (with reason and owner) or changed (with the new plan). Attach the list to the RFC.
