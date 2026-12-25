# 126 · Accessibility Compliance at Scale

> Level: L5 · Part 24 · Builds on: 14, 21, 54, 55

<!-- casebook:start -->
**On the Casebook:** [this chapter with its demo drawn as charts](https://frontendcasebook.com/book/126-accessibility-compliance-at-scale/). Bug cases on this topic: [sr-only Without Hiding Focus](https://frontendcasebook.com/screen-reader-only-class/).
<!-- casebook:end -->

## The problem

A SaaS company with 400 screens and 30 product teams starts selling to European retailers and US city governments. Procurement asks for an Accessibility Conformance Report, the document that states, criterion by criterion, how the product meets WCAG. The company has one, written by a consultant two years ago. A buyer's tester opens the product with a screen reader, finds that the new date picker cannot be used from the keyboard and that the report says it can, and the deal stalls. Meanwhile the accessibility backlog holds 1,000 issues, and the team that owns it fixes whichever ones are cheapest.

Rules now make this a release requirement. The European Accessibility Act applies to a listed set of products and services placed on the EU market after 28 June 2025, among them e-commerce and banking, with an exemption for service businesses with fewer than 10 employees and under €2 million in turnover. In the US, the ADA Title II rule requires WCAG 2.1 AA from state and local governments, from April 2027 for large ones. WCAG 2.2, a W3C Recommendation since October 2023 and updated in December 2024, is the current version. At this scale accessibility becomes an engineering system: checks in the pipeline, shared components, manual testing and an honest report.

## How it works

![Diagram: components and CI, then manual checks, then conformance report](diagram.svg)

**Catching issues.** `detect` follows 1,000 issues introduced over a year. Each has a 57% chance of being the kind automated rules find, matching axe-core's own figure for the average share of WCAG issues it detects. Half come from hand-built widgets, and 20% block a task entirely.

- **An external audit once a year**: every issue reaches users and stays live for 228.2 days on average; 197 blocking issues stay live over 30 days.
- **Plus automated rules on every pull request** (chapter 54): 388 issues reach users and the average drops to 87.4 days. The rest need a person: focus order, whether alt text means anything, what a screen reader announces.
- **Plus shared accessible components instead of hand-built widgets** (chapter 21): a tested combobox, dialog and date picker prevent most widget issues from being written at all: 232 reach users, 52.5 days on average.
- **Plus a keyboard and screen reader pass on changed flows each release**: the same 232 reach users, but for 2.8 days on average, and only 3 blocking issues outlive 30 days.

Automated rules are cheap, fast and never tired, and they are the floor. Shared components are the biggest lever per hour spent, because one fix reaches every team. Manual testing is the only way to catch what users actually hit, and it scales when it is scoped to the flows a release changed.

**Choosing what to fix.** `triage` takes a backlog of 1,000 open issues and 120 engineer-days for the quarter. 15% block a task, and the flows they sit on see 10 to 100,000 sessions a day.

- **Oldest first**: 40 issues fixed, 1,192,413 sessions a day still blocked.
- **Level A criteria before AA**: 44 fixed, 1,237,881 still blocked. WCAG sets levels by factors such as whether a workaround exists and whether every site can meet a criterion, not by how many users a failure blocks.
- **Cheapest first, to close the most issues**: 120 fixed, 1,119,669 still blocked. The count looks good on a dashboard.
- **Blocked tasks on the busiest flows first, per day of effort**: 58 fixed, 326,735 still blocked, and less than half of the total impact left.

**Keeping the report true.** `report` follows two years of releases every 14 days, each with a 30% chance of breaking a criterion the conformance report claims.

- **Written once by a consultant**: 3,175 days of false claims a year, 8.70 false claims on a typical day.
- **Reviewed once a year**: 1,645 days a year.
- **Regenerated each release from automated results**: 2,580 days a year, worse than a yearly review, because most broken criteria need a person to notice.
- **Regenerated each release from automated results and a manual checklist**: 14 days a year, and no claim stays false for more than one release.

Build the report from evidence: for each criterion, the automated rules that cover it (W3C's ACT Rules describe tests in a shared format), the manual checklist steps, and the last result. Then "Supports" means a test passed last release, not that someone once said so. Public procurement in Europe checks against EN 301 549, which maps WCAG to its own clauses, so keep that mapping in the same data.

## The code

- [`issues`, `DETECT`, `detect`](accessibility-compliance-at-scale.ts): how issues are caught
- [`backlog`, `TRIAGE`, `triage`](accessibility-compliance-at-scale.ts): which issues are fixed first
- [`breaks`, `REPORT`, `report`](accessibility-compliance-at-scale.ts): how the conformance report is kept

## Run it

```bash
npx tsx chapters/part-24/126-accessibility-compliance-at-scale/demo.ts
npx vitest run 126-accessibility-compliance-at-scale
```

<!-- demo-output:start -->
```text
MODEL: a SaaS product with 400 screens and 30 teams, sold to EU businesses (European Accessibility Act) and US public bodies (ADA Title II)
[1/3] 1,000 accessibility issues a year; 57% of the kind automated rules find; half from hand-built widgets; 20% block a task
how issues are caught                                                 issues that reach users  days each issue is live, average  blocking issues live over 30 days
--------------------------------------------------------------------  -----------------------  --------------------------------  ---------------------------------
an external audit once a year                                         1000                     228.2                             197
plus automated rules on every pull request                            388                      87.4                              71
plus shared accessible components instead of hand-built widgets       232                      52.5                              45
plus a keyboard and screen reader pass on changed flows each release  232                      2.8                               3
[2/3] a backlog of 1,000 open issues and 120 engineer-days for the quarter
which issues are fixed first                                 issues fixed  sessions a day still blocked  impact left, share of start
-----------------------------------------------------------  ------------  ----------------------------  ---------------------------
oldest first                                                 40            1192413                       95.4%
level A criteria before AA                                   44            1237881                       97.0%
cheapest first, to close the most issues                     120           1119669                       88.6%
blocked tasks on the busiest flows first, per day of effort  58            326735                        48.3%
[3/3] two years of releases every 14 days; each breaks a criterion the conformance report claims with chance 30%
how the conformance report is kept                                      days of false claims a year  false claims on a typical day  longest false claim, days
----------------------------------------------------------------------  ---------------------------  -----------------------------  -------------------------
written once by a consultant                                            3175                         8.70                           730
reviewed once a year                                                    1645                         4.51                           365
regenerated each release from automated results                         2580                         7.07                           730
regenerated each release from automated results and a manual checklist  14                           0.04                           14

RESULT: a yearly audit alone let 1000 issues reach users for 228.2 days on average; automated rules on every pull request cut that to 388; shared components to 232; a manual pass on changed flows each release cut the average to 2.8 days and blocking issues live over 30 days from 197 to 3
        with 120 engineer-days, fixing the cheapest issues closed 120 but left 1119669 sessions a day blocked; fixing blocked tasks on the busiest flows first closed 58 and left 326735
        a report written once carried 3175 days of false claims a year and a yearly review 1645; regenerating it from automated results alone still carried 2580, because most broken criteria need a person to notice; adding a manual checklist each release cut it to 14
```
<!-- demo-output:end -->

## Trade-offs

Automated checks in CI slow pull requests slightly and produce false alarms when rules are configured badly; keep the rule set strict and the exceptions reviewed. Shared components move work to a central team and need adoption, which means migration work in every product team (chapter 67) and a way to see who still uses hand-built widgets. Manual passes need trained people and a scope; testing every screen every release does not scale, and testing nothing changes nothing. Prioritizing by impact needs traffic data per flow and a severity scale people agree on. An evidence-based report takes engineering time to build, and it will show buyers more "Partially supports" entries than a hand-written one. Those entries are what survive a buyer's own test. Legal exemptions exist, such as the disproportionate burden claim in the European Accessibility Act, but they need documented evidence and review, and they are not a plan.

**Model limits:** issues and breaks are independent; automated rules find every issue of their kind at once; an audit finds 90% of what exists; shared components prevent a fixed share of widget issues; each manual pass has the same chance of finding an issue; traffic and severity are known exactly; effort estimates are right; customer reports arrive after exactly 90 days.

## How it's done in production

- [WCAG 2.2](https://www.w3.org/TR/WCAG22/): the success criteria, conformance levels and the relative luminance definition
- [Your Europe: accessibility requirements](https://europa.eu/youreurope/business/selling-in-eu/selling-goods-services/accessibility/index_en.htm): what the European Accessibility Act covers, from when, and the exemptions
- [ADA Title II web rule](https://www.ada.gov/resources/2024-03-08-web-rule/) and [Section 508 applicability](https://www.section508.gov/develop/applicability-conformance/): US requirements for public bodies and federal agencies
- [ETSI EN 301 549 V4.1.1](https://www.etsi.org/deliver/etsi_en/301500_301599/301549/04.01.01_60/en_301549v040101p.pdf): the European standard used in public procurement, aligned with WCAG 2.2 since this 2026 version
- [axe-core](https://github.com/dequelabs/axe-core): automated rules and what share of issues they find
- [W3C ACT Rules](https://www.w3.org/WAI/standards-guidelines/act/rules/) and [WCAG-EM](https://www.w3.org/WAI/test-evaluate/conformance/wcag-em/): shared test rules and a method for evaluating a whole site
- [HTML: sequential focus navigation](https://html.spec.whatwg.org/multipage/interaction.html#sequential-focus-navigation): how the Tab order is defined

## Interview angle

1. How would you make a 400-screen product accessible and keep it that way? *Hint:* Automated rules in CI, shared components, and a manual pass on changed flows: average issue life from 228.2 days to 2.8. *Follow-up:* Which of those would you fund first?
2. What can automated accessibility testing not catch? *Hint:* Meaningful alt text, focus order, what a screen reader announces; about 43% of issues on axe-core's own estimate. *Follow-up:* How would you scope manual testing?
3. Why do shared components matter more than audits? *Hint:* One fix reaches every team, and most widget issues are never written: 388 shipped issues down to 232. *Follow-up:* How do you find teams still using hand-built widgets?
4. How would you prioritize an accessibility backlog? *Hint:* By blocked tasks times traffic per day of effort: 326,735 sessions a day still blocked against 1,119,669 when fixing the cheapest first. *Follow-up:* Where does the traffic data come from?
5. What is an Accessibility Conformance Report, and how do you keep it true? *Hint:* Generate it from per-criterion evidence each release: 14 days of false claims a year against 3,175. *Follow-up:* What do you do with criteria that only a person can test?
6. What does the European Accessibility Act require of a SaaS product? *Hint:* Listed products and services, such as e-commerce and banking, placed on the EU market after 28 June 2025 must meet its requirements; very small service businesses are exempt. *Follow-up:* How does EN 301 549 relate to WCAG?
7. How is the order of the Tab key determined? *Hint:* Positive tabindex values first in ascending order, then tabindex 0 and natively focusable elements in document order; inert and hidden content is skipped. *Follow-up:* Why are positive tabindex values a red flag?
8. How do you check text contrast? *Hint:* The lighter relative luminance plus 0.05 over the darker plus 0.05; 4.5:1 for normal text and 3:1 for large text at AA. *Follow-up:* What counts as large text?

## Red flags

- An accessibility audit once a year as the whole plan
- An overlay script that promises compliance
- A conformance report nobody can trace to a test
- Positive tabindex values
- Hand-built dropdowns and dialogs in every team
- A backlog sorted by count of issues closed
- Screen reader testing that never happens before release

## Challenges

1. **`checkContrast`**: given foreground and background colors as `#rgb` or `#rrggbb` and optional text `{ pt, bold }` (default 12 pt, not bold), return `{ ratio, large, aa, aaa }`. Compute relative luminance as WCAG 2.2 defines it (channels over 255, linearized with the 0.04045 threshold, weighted 0.2126, 0.7152 and 0.0722), and the ratio as the lighter plus 0.05 over the darker plus 0.05. Text is large at 18 pt, or 14 pt and bold. AA needs 4.5 (3 for large text); AAA needs 7 (4.5 for large). Throw for anything that is not a hex color.
2. **`tabOrder`**: given elements in document order `{ id, tag, parent?, tabindex?, disabled?, hidden?, inert?, href?, type?, contenteditable? }`, return the ids the Tab key visits. Skip anything that is hidden or inert or has such an ancestor, disabled `button`, `input`, `select` and `textarea` elements, and `input` elements of type `hidden`. With a `tabindex`, an element is visited when it is 0 or more; without one, form controls, `a` elements with an `href`, and `contenteditable` elements are visited. Visit positive `tabindex` values first in ascending order, ties in document order, then the rest in document order.

```bash
npx vitest run --config vitest.challenges.config.ts 126-accessibility-compliance-at-scale
```

Stuck? Peek at the reference solutions on the [solutions branch](https://github.com/AnimeshPandey/frontend-design-mastery/tree/solutions/chapters/part-24/126-accessibility-compliance-at-scale).

## Go further

- [Chapter 14](../../part-03/14-selection-and-focus/) (selection and focus): managing focus in a single-page app
- [Chapter 21](../../part-04/21-accessible-patterns/) (accessible patterns): the components worth building once
- [Chapter 54](../../part-14/54-testing-architecture/) (testing architecture): where automated checks run
- [Chapter 55](../../part-14/55-performance-regression-and-budgets/) (performance regression and budgets): the same budget idea, applied to accessibility
- [Chapter 68](../../part-16/68-component-api-design/) (component API design): APIs that make the accessible path the easy one
