# 136 · Threat Modeling a Frontend

> Level: L6 · Part 26 · Builds on: 23, 24, 84

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/136-threat-modeling-a-frontend/).
<!-- casebook:end -->

## The problem

A SaaS product's frontend is a single-page app behind a backend for frontend, served from a CDN, with six third-party scripts, file uploads and an embeddable widget. The annual penetration test comes back with 60 findings. In the demo they carry $569k of expected loss a year between them, and the security budget for fixes this year is 120 engineer-days. Fixing them in the order the report lists them leaves $488k of that loss in place this year. Meanwhile 300 changes ship over the year, and 13 of them add a threat nobody has written down.

Part 25 taught the attacks one at a time. This chapter is about the method that decides which ones matter for your product, in what order to fix them, and when to look again. A threat model answers four questions, in the Threat Modeling Manifesto's words: what are we working on, what can go wrong, what are we going to do about it, and did we do a good enough job. The demo measures the second and third questions, and the cost of asking them too rarely.

## How it works

![Diagram: data flows, then trust boundaries, then ranked threats](diagram.svg)

`threats` draws 60 threats for the frontend. Each has a kind (injection, session, logic, supply chain or data exposure), a yearly likelihood, an impact in thousands of dollars from a long-tailed distribution (most are small, a few are very large), a fix cost in engineer-days, and whether it sits on a trust boundary such as browser to backend, page to third-party script, or extension to page.

`burnDown` fixes threats one after another in a given order and charges each one its expected loss (likelihood times impact) for the share of the year it stays open. Four orders compete. The report's own order cost $488k this year and fixed 16 threats. Highest impact first cost $319k, and highest expected loss first $316k, because a rare catastrophe and a likely nuisance can sit next to each other on an impact list. Ranking by expected loss per engineer-day cost $263k, fixed 24 threats, and left $125k for next year. It wins because cheap fixes for threats with a large expected loss come first, the same rule that minimizes weighted waiting time in scheduling.

`find` asks how many of 40 real threats a team discovers at all. An OWASP Top 10 checklist found 19 and missed $124k of yearly loss: it is good at injection and weak at anything specific to the product. Drawing the data flows and asking what can go wrong where data crosses a trust boundary found 27 and missed $94k. Business logic flaws, such as a coupon that applies twice or an invite link that grants admin, never appear on a data-flow diagram, so `findChance` gives the diagram only a 30% chance at them. Adding abuse cases written with product ("what would a fraudster try?") found 29 and cut the missed loss to $36k.

`changes` ships 300 changes; each has a 15% chance to touch a trust boundary (a new API, a new third-party script, a new upload path), and those that do are twenty times as likely to add a threat. `cadence` measures how long each new threat stays open. A yearly review left the 13 new threats open 1,580 threat-days for 40 hours of work. A threat question on every pull request cut that to 1,137 but cost 75 hours and missed 9 for the whole year, because a busy reviewer catches each one only half the time. A modeling session triggered only when a change touches a boundary, plus the yearly review, cut it to 679 threat-days for 118 hours.

## The code

- [`threats`, `loss`, `ORDERS`, `burnDown`](threat-modeling-a-frontend.ts): ranked fix orders and expected loss over a year
- [`FINDERS`, `findChance`, `find`](threat-modeling-a-frontend.ts): how many threats each discovery method finds
- [`changes`, `CADENCE`, `cadence`](threat-modeling-a-frontend.ts): new threats from changes and how long they stay unseen

## Run it

```bash
npx tsx chapters/part-26/136-threat-modeling-a-frontend/demo.ts
npx vitest run 136-threat-modeling-a-frontend
```

<!-- demo-output:start -->
```text
MODEL: a SaaS frontend (SPA, backend for frontend, CDN, third-party scripts, uploads, embeds) and one security team
[1/3] 60 known threats worth $569k of expected loss a year, 120 engineer-days to fix them this year
fix order                                          expected loss this year ($k)  threats fixed  expected loss left next year ($k)
-------------------------------------------------  ----------------------------  -------------  ---------------------------------
the order the pen test report listed them          488                           16             375
highest impact first                               319                           19             167
highest expected loss first (likelihood x impact)  316                           15             162
highest expected loss per engineer-day             263                           24             125
[2/3] Finding the threats in the first place: 40 real threats, one draw each
method                                                                threats found of 40  expected loss of the ones missed ($k a year)
--------------------------------------------------------------------  -------------------  --------------------------------------------
an OWASP Top 10 checklist                                             19                   124
a data-flow diagram, asking what can go wrong at each trust boundary  27                   94
plus abuse cases written with product                                 29                   36
[3/3] 300 changes ship in a year; some add a new threat
when the team models                                                      threat-days open  new threats unseen at year end  hours spent
------------------------------------------------------------------------  ----------------  ------------------------------  -----------
a yearly review of the whole app                                          1580              0                               40
a threat question on every pull request                                   1137              9                               75
a session when a change touches a trust boundary, plus the yearly review  679               0                               118

RESULT: the pen test's order cost $488k of expected loss this year and fixed 16 threats; impact first $319k; expected loss first $316k; loss per engineer-day $263k with 24 fixed and $125k left, against $569k if nothing is fixed
        a Top 10 checklist found 19 of 40 threats and missed $124k a year; a data-flow diagram found 27 and missed $94k; adding abuse cases found 29 and missed $36k of $262k
        13 of 300 changes added a threat; a yearly review left them open 1580 threat-days for 40 hours; a question on every pull request 1137 threat-days with 9 never seen, for 75 hours; boundary-triggered sessions 679 threat-days for 118 hours
```
<!-- demo-output:end -->

## Trade-offs

Ranking by expected loss per engineer-day needs two estimates people dislike making: a likelihood and a cost. Both are rough, so use bands (low, medium, high) and revisit them, but do not skip them: a severity rating leaves out what each fix costs, and the demo's orders by impact and by expected loss both cost more. Data-flow diagrams take time to draw and go stale; keep them small and in the repository next to the code so a change to a flow changes the diagram. Abuse cases need product managers and support in the room, which costs their time and is the best of the demo's methods at finding logic flaws. Boundary-triggered sessions need a reliable trigger: rules that match each diff (a new route in the backend for frontend, a new script tag, a new `postMessage` listener) flag 85% of boundary changes in the model, and the yearly review catches what the trigger misses. A question on every pull request feels thorough and mostly produces ticked boxes.

**Model limits:** likelihoods, impacts and costs are drawn, not measured; fixes run one at a time with no parallel work or partial mitigations; each threat gets one draw, and each discovery method finds it if the draw falls under a fixed chance by kind and trust boundary; new threats come only from changes, and the yearly review always finds them. Real threat lists change as fixes land and attackers adapt.

## How it's done in production

- [Threat Modeling Manifesto](https://www.threatmodelingmanifesto.org/): the four questions, and values such as a culture of finding and fixing design issues over checkbox compliance
- [OWASP Threat Modeling Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html): data-flow diagrams as arguably the most common first step, trust boundaries, and keeping the model somewhere the team can update it
- [Microsoft: Threat Modeling Tool threats](https://learn.microsoft.com/en-us/azure/security/develop/threat-modeling-tool-threats): STRIDE (spoofing, tampering, repudiation, information disclosure, denial of service, elevation of privilege) with examples for each category
- [OWASP ASVS](https://asvs.owasp.org/): version 5.0.0 of the verification requirements, a source of "did we do a good enough job" checks per level
- [NIST SP 800-218, the Secure Software Development Framework](https://csrc.nist.gov/pubs/sp/800/218/final): where design review and risk-based prioritization sit in a secure development process
- [OWASP Top 10:2025](https://top10.owasp.org/2025/): an awareness document of the most critical web application risks, a starting place rather than a complete list, and the demo's reminder of what a generic list misses

## Interview angle

1. You inherit 60 findings and 120 engineer-days. In what order do you fix them? *Hint:* By expected loss per engineer-day: it cost $263k against $488k for the report's order and fixed 24 threats instead of 16. *Follow-up:* What do you do when product disputes the likelihood estimates?
2. Why is "fix the critical ones first" not the best plan? *Hint:* Severity leaves out what each fix costs, so a slow fix for a rare catastrophe can hold up many cheap ones; impact first cost $319k. *Follow-up:* When would you still fix a high-impact, low-likelihood threat early?
3. How do you find threats specific to your product? *Hint:* Draw the data flows, mark trust boundaries and ask what can go wrong at each crossing, then add abuse cases with product; that found 29 of 40 against 19 for a Top 10 checklist. *Follow-up:* Who should be in the room for abuse cases?
4. Where are the trust boundaries in a typical single-page app? *Hint:* Browser to backend for frontend, page to third-party scripts and iframes, extensions to the page, uploads to the app, and the backend to each vendor API. *Follow-up:* Which one does your current architecture make hardest to see?
5. How do you keep a threat model current as the product changes weekly? *Hint:* Trigger a short session on changes that touch a boundary and keep a yearly review: 679 threat-days against 1,580 for the review alone. *Follow-up:* How do you detect a boundary change automatically in CI?
6. Why does a security question on every pull request disappoint? *Hint:* Reviewers tick the box: only 4 of the 13 new threats were caught and 9 stayed unseen all year, at 75 hours. *Follow-up:* What would make the question worth answering?
7. What belongs in the output of a threat model for a frontend team? *Hint:* The diagram, the list of threats with likelihood, impact and owner, the decision per threat (fix, mitigate, accept), and the checks that prove it. *Follow-up:* Where do accepted risks get recorded and revisited?
8. How do you tell whether threat modeling is working? *Hint:* Track threats found before release against those found by pen tests and incidents, and the expected loss left open each quarter. *Follow-up:* What number would make you change the method?

## Red flags

- Fixing findings in report order or by severity alone
- A threat model written once for a security review and never opened again
- Diagrams that show components but no trust boundaries or data
- No product or support people when listing what can go wrong
- A mandatory security checkbox on every pull request instead of triggered sessions
- Accepted risks with no owner and no date to revisit

## Challenges

1. **`crossings`**: from a map of element to trust zone and a list of data flows, return the flows that cross between zones, in input order, without repeats, each labelled `zone -> zone`; throw on an element with no zone.
2. **`planFixes`**: rank threats by expected loss per engineer-day (ties by id), fill each quarter's capacity by walking the ranked list and taking every fix that still fits, keep the rest for later quarters, and report fixes larger than a quarter as unschedulable.

```bash
npx vitest run --config vitest.challenges.config.ts 136-threat-modeling-a-frontend
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-26/136-threat-modeling-a-frontend).

## Go further

- [Chapter 84](../../part-19/84-decision-frameworks-and-adrs/) (decision frameworks and ADRs): recording which risks were accepted and why
- [Chapter 85](../../part-19/85-tech-debt-and-roi/) (tech debt and ROI): the same cost-of-delay ranking applied to engineering work
- [Chapter 128](../../part-25/128-xs-leaks-and-side-channels/) (XS-Leaks and side channels): a boundary most diagrams leave out
- [Chapter 135](../../part-25/135-browser-incident-response/) (browser incident response): what happens to the threats you accepted
- [Chapter 137](../137-browser-extensions/) (browser extensions): the trust boundary inside the user's own browser
