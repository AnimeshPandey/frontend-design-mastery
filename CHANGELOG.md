# Changelog

## v3.26.1

- 88 and 160: how AG-UI 1.0 declares its version, and that replaying missed events needs your own client.

## v3.26.0

- 190 a swipe that does not fight the scroll: choosing an axis, speed at release, pointercancel, touch-action, and a button for the same action.

## v3.25.0

- 189 typing in any language: Enter while a word is composed, four ways to count characters, keeping the caret through reformatting, and matching that does not change the word.

## v3.24.0

- 188 reading a response as it arrives: records and characters cut across chunks, backpressure, cancel that reaches the source, and when a progress percentage is possible.

## v3.23.0

- 186 an extraction that knows when to ask: a design round on reading invoices with a model, choosing which rows a person checks, and saying how good the unchecked rows are.
- 187 a read that sees your write: why a page read from a replica can show the old value after a save, and how to route reads so it does not.

## v3.22.0

- 184 popover placement: flip, size and shift, an arrow that stays on its anchor, the boundary a clipping panel gives, the side kept between scroll updates, and the containing block a transform creates.
- 185 a deploy that drains: a design round on replacing instances without losing requests or streams.

## v3.21.0

- 183 keyboard shortcuts: naming a key across layouts, input methods and AltGr, keys that belong to typing, layered scopes with modal ones, sequences and conflicts, and the off switch for single letter shortcuts

## v3.20.0

- 182 a tree you can tick, open and walk with the keyboard: choices stored once and inherited, mixed states, the rows on screen, the keys of the tree view pattern, and lazy folders where the newest reply wins.

## v3.19.0

- 179 a lease that fences: a number that rises with each lease and is compared by the store, so a worker that paused cannot write over newer work.
- 180 a cache that stays honest: one load shared by everyone who misses, and a generation per key so a slow reply cannot put back an old value.
- 181 one limit across many servers: one shared count checked and raised in a single step, fixed and sliding windows and a token bucket, and when to ask the caller to come back.

## v3.18.0

- 175 cursor pagination that holds: a sort that ends in a unique column, and an opaque cursor that keeps its filter, so rows are not skipped or repeated while the list changes.
- 176 the cascade as a function: importance, style attribute, layer, specificity, scope proximity and order, as code.
- 177 an approval that still means yes: a design round on binding a yes to the exact action, and checking again when it runs.
- 178 a migration you can prove: strict parsing, writes by the source id so a rerun is safe, and reconciliation against the source totals.

## v3.17.0

- 174 retrieval that respects permissions: filter before ranking, key cached answers by what the reader may see, and check at the source before the prompt.

## v3.16.0

- 173 money in the browser: minor units in a bigint, reading a typed amount in a locale, and splits that add up.

## v3.15.0

Two more chapters in Part 29.

- 171 outbound requests without SSRF: check where a URL really goes, on every redirect.
- 172 an outbox that survives a crash: the change and the message are saved together, and delivery may repeat.

## v3.14.0

- 170 stacking contexts and the top layer: a paint order model checked against real browsers on random trees.

## v3.13.0

Three more chapters: 169 in 29 parts.

- 167 authorization on every object: each route that takes an id is called as every user with every id.
- 168 IndexedDB upgrades with several tabs open, with a lab that records what browsers do.
- 169 a token budget that holds when calls overlap: the worst case is set aside before each call.

## v3.12.0

Two more chapters: 166 in 29 parts.

- 165 webhooks that arrive twice: signature checks, a store of handled events, and retries that do not repeat work.
- 166 resumable uploads: a large file sent in parts, so a dropped connection costs one part and not the whole file, and a hash per part so a changed file is never mixed with the old one.

## v3.11.0

Part 28 answers its hardest follow-up questions in code, each with a test:

- 152: stop the other work when one promise fails (`allOrAbort`).
- 153: cancel a retry in the middle of its wait (`abortable`).
- 154: event names and payloads checked at compile time.
- 155: an LRU cache with its own doubly linked list (`createLinkedLru`).
- 156: a clone for trees too deep for recursion (`cloneDeepTree`).
- 157: the path to the first difference (`firstDifference`).

Fixed: `deepEqual` in 157 accepted a non-enumerable property in place of a listed one.

## v3.10.0

One more chapter: 164 chapters in 29 parts, 38 mocks, 656 quiz questions and 1312 flashcards.

- 164 measured rows and scroll anchoring: a virtual list that keeps the reader's place when rows turn out taller than guessed, and a browser lab showing where native scroll anchoring holds and where it corrects twice.

## v3.9.0

Three more chapters: 163 chapters in 29 parts, 38 mocks, 652 quiz questions and 1304 flashcards.

- 161 an MCP server that checks authorization: whose token it is, who it is for and what it allows, before a tool runs.
- 162 an agent run that survives a crash: an event log replayed after a redeploy, and a keyed tool call so the refund is paid once.
- 163 flex item sizing: how one line of flex items shares space, why an item will not shrink below its content, and a browser lab that checks the model on 1,000 random rows.

## v3.8.1

The tests for the two challenges in chapter 160 are now one block each, so the Casebook can read them. The contract check now requires that shape.

## v3.8.0

One more chapter in Part 29, AI agents on the server: 160 chapters in 29 parts, 38 mocks, 640 quiz questions and 1280 flashcards.

- 160 the agent stream from the server: AG-UI events in order, a numbered log that a reconnecting screen reads from, one tool call however often the connection drops, and errors that say nothing private.

## v3.7.0

One more chapter in Part 29, AI agents on the server: 159 chapters in 29 parts, 38 mocks, 636 quiz questions and 1272 flashcards.

- 159 retrieval you can measure: two ways to cut pages, keyword, meaning and fused ranking, recall at 3 and mean reciprocal rank on a marked question set, with challenges.

## v3.6.1

The two challenges in chapter 158 have titles in the same shape as every other chapter, so the Casebook can read them. The contract check now requires that shape.

## v3.6.0

Part 29 begins, AI agents on the server: 158 chapters in 29 parts, 38 mocks, 632 quiz questions and 1264 flashcards.

- 158 the agent loop on a server: step limits, repeated call checks, tool timeouts, token budgets and cancellation, with two challenges.
- LLM risk links point to the OWASP 2026 edition.
- Fact-check records for chapters 148 to 157.

## v3.5.0

Part 28, JavaScript you are asked to build: 157 chapters in 28 parts, 38 mocks, 628 quiz questions and 1256 flashcards.

- 152 promise combinators, 153 concurrency limits and retries, 154 event emitters, 155 LRU cache and memoize, 156 deep clone, 157 deep equality. Each shows the short answer failing and has two challenges.
- Five glossary entries: backoff with jitter, concurrency limit, least recently used cache, memoisation and promise combinator.
- Study plan week 25 and a Build it yourself track.

## v3.4.1

The quiz file had four comments inside its array, which stopped the Casebook from reading it. They are removed, and the contract check now requires the array to parse as JSON.

## v3.4.0

Four more TypeScript chapters: 151 chapters in 27 parts, 38 mocks, 604 quiz questions and 1208 flashcards.

- 148 conditional and mapped types, 149 type-check performance, 150 migrating to TypeScript 6 and 7, 151 types for published packages.
- `lib/tsc.ts` runs the compiler's command line for TypeScript 5 or 7 over a temporary project, so a demo can count types, compare emitted files and resolve a fake package the way a consumer would.
- Six glossary entries: conditional exports, conditional type, declaration file, distributive conditional type, mapped type and tail-recursive conditional type.
- The TypeScript study track now covers weeks 23 and 24.

## v3.3.1

Three quiz prompts in Part 27 wrote generics with angle brackets, which the Casebook reads as markup. They are reworded, and the contract check now rejects `<` before a letter in any quiz prompt or option.

## v3.3.0

TypeScript: 147 chapters in 27 parts, 38 mocks, 588 quiz questions and 1176 flashcards.

- Part 27, TypeScript: 144 inference and generics, 145 narrowing and discriminated unions, 146 variance and assignability, 147 types at the runtime boundary.
- `lib/typecheck.ts` runs the TypeScript 7 compiler over code and returns its diagnostics and inferred declarations, so a demo can show what compiles and a challenge can require that a wrong call does not. The repository's own type check stays on TypeScript 5.
- `concepts.json` gains a "TypeScript" category. Five glossary entries: discriminated union, excess property check, type assertion, type predicate and variance.
- Study plan week 23, a TypeScript track and short track, and one goal row in the README.

## v3.2.0

Eight findings from a review of the book against current browsers and accessibility rules. Counts are unchanged: 143 chapters in 26 parts, 38 mocks, 572 quiz questions and 1144 flashcards.

- Diagrams: the arrows in all 143 diagrams were #262B33 on the #0B0D10 background, 1.37:1; they now use #8B919B, the colour of each diagram's title, at 6.13:1 (WCAG 1.4.11 asks 3:1 for graphics that carry meaning). Each diagram's `aria-label` and its image alt text in the README name the three boxes in order, such as "Diagram: LCP, then INP, then CLS", instead of only the chapter title. Chapter 61's boxes, which read "1", "000" and "000 points", now read "1,000,000 points", "downsampler" and "2,000 drawn points". `scripts/diagram.ts` draws every diagram, `npm run new:chapter` uses it, and `check:contract` fails when a diagram or its alt text differs from what it draws.
- Chapter 41's `auditContrast` computes the WCAG 2.2 contrast ratio and counts pairs below 4.5:1, or below a ratio you pass, such as 3 for large text. It used to flag only a pair whose two colours were identical, so pale grey on white passed. The demo adds #aaa on white (2.32:1) and now fails 2 of 4 pairs.
- Chapter 20 defines INP as the slowest interaction, ignoring one for every 50 on the page, and CLS as the largest session window of shifts less than 1 s apart and at most 5 s long; the model still adds every shift, which gives the same score on its trace. "Textbook formulas" is now "simplified formulas".
- Chapter 80's back/forward cache table says it describes desktop Firefox, and the `Cache-Control: no-store` red flag says what each browser does: Firefox, and Safari over HTTPS, never restore the page, while Chrome drops it after 3 minutes or on any cookie change.
- Chapter 21 starts a modal from `<dialog>` and `showModal()`, which makes the page inert, closes on Escape and returns focus, and names `closedby="any"` for closing on an outside press (Chrome 134, Firefox 141, Safari 27.3). Interview answer 1 prefers it to a hand-built trap.
- Chapters 05 and 129 name browser support instead of "where available": `scheduler.yield()` is in Chrome 129 and Firefox 142, `setHTML` in Chrome 146 and Firefox 148, and neither is in Safari yet.
- Each changed chapter's record in `docs/checks/` ends with an "After this check (v3.2.0)" note naming the change and its source.

## v3.1.2

Source links. Counts are unchanged.

- The weekly link check (`npm run check:links`, every Monday) now retries timeouts, rate limits and server errors, reports a link that redirects to a different page, and checks that a `#fragment` exists on the page. It lists what needs fixing by chapter in one "Source links need attention" issue, which it opens, updates, and closes once the links pass. Sites that refuse automated requests appear in a collapsed "could not verify" list and do not keep the issue open.
- 112 links in 64 chapter READMEs point at the pages they had moved to: 38 RFC links use the `.html` document, since `rfc-editor.org/rfc/rfcNNNN` now redirects to the RFC's info page and drops the section anchor; 26 MDN links follow MDN's move of its CSS pages under `Reference/` and `Guides/`; 48 others follow their sites' moves (OWASP Top 10, OpenAI's API docs, the AWS Builders' Library and more).

## v3.1.1

Two fixes after v3.1.0. Counts are unchanged.

- Chapter 109's challenge 1 refuses an expired subject token, an actor outside its audience and an actor outside its `may_act` with `invalid_request`, as RFC 8693 §2.2.2 requires for an unacceptable subject or actor token. It asked for `invalid_grant` and `unauthorized_client` before. The challenge tests, the README and the check record change, and the solutions branch answers the new tests.
- The Casebook line in 46 chapter READMEs is regenerated from the Casebook's current case mapping. Chapter 128 no longer lists the tree-shaking case, which matched only on the words "side effects".

## v3.1.0

Fact-checked: every checkable claim in the 143 chapters is checked against a primary source or by running the code, and 24 more chapters gain a third comparison. Counts are unchanged: 143 chapters in 26 parts, 38 mocks, 572 quiz questions and 1144 flashcards.

- `docs/checks/` holds one record per part, also on the docs site: each claim, the source it was checked against, the verdict and what changed. Of 6919 claims, 3238 were correct, 270 fixed, 833 tightened, 61 softened for want of a primary source, and 2517 match the demo output.
- Each fix changes the README, demo, tests, quiz and flashcard source together. Where a chapter's figure or claim changed, the summary rows in the README and part READMEs, the cheat sheet, glossary, mock interviews, worked ADRs 0003 and 0013, the labs README and `concepts.json` follow it.
- Model fixes: `lib/clock`'s `settle` and `advanceAsync` no longer resume await chains 1 ms late per hop; 06 treats an age equal to max-age as stale everywhere; 85's `optimum` refuses more than 30 items instead of overflowing its subset mask; 91's `applyPatch` test op compares objects structurally; 97's scheduled plan changes are always one step up; 121 no longer counts forged audit events that were lost (50 → 44 per 10,000); 125 averages messages readable with stolen keys over the groups with a theft (965 → 9842, 22 → 223). 85, 91, 97, 121 and 125 each come with a test that failed before the fix.
- Challenge fixes: 10 and 17 test the behaviour they name; 23 requires refresh-token reuse detection (RFC 9700 §4.14.2); 83's expected `Vary` list names every header the hints set; 85 adds a mutual-prerequisite case; 117 no longer counts `allow-top-navigation-to-custom-protocols` as top-page navigation. The solutions branch answers all of them.
- Chapters 53-63, 67, 69-71, 73, 75-77, 80, 82, 83, 90 and 134 each add a third comparison, as 01-41 did in v2.8.0: a `[3/3]` table in the demo with a third RESULT line, a hand-computed unit test, README paragraphs and a Model limits line on the new numbers, and interview questions rewritten around them. A few examples: 53 runs five retry policies against a slowdown caused by load, 61 counts the pixels each downsampler draws wrong (M4 none), 62 replays a time-zone rule change with five days' notice, 77 runs the isolation plans in three engines, and 134 asks what install-time provenance checks stop.
- CI and site: `test:challenges-should-fail` retries a file that crashed before collecting tests; `check:determinism` allows 180 s with one retry and reports a timeout as one; `check:contract` requires each diagram's title to match its README heading; a pull request's Pages run no longer cancels the deploy from `main`. The unit suite has 687 tests in 148 files.

## v3.0.1

Links and results for readers outside the repo. No chapter content changes.

- `labs/results.json` records each browser lab's result on Chromium, Firefox and WebKit at this release. `npm run labs:results` runs the labs and writes it.
- The docs site's home page is a landing page: what the book is, who it is for, the formats, and the 26 parts, each linked to its charted copy on frontendcasebook.com. Every page has a footer to the author's site, the Casebook, the landing page and the repo. The site also serves `llms.txt`.
- `llms.txt` names the Casebook copy as the main place to read the book.
- Each chapter README links its charted copy on frontendcasebook.com and up to four Casebook cases on the same topic, between `<!-- casebook:start -->` and `<!-- casebook:end -->`. The Casebook's `scripts/content/fdm-readme-headers.mjs` writes that block, so rerunning it keeps the links current.

## v3.0.0

Repository layout: chapters move into part folders and the root shrinks to entry points. Content is unchanged: 143 chapters in 26 parts, 38 mocks, 572 quiz questions and 1144 flashcards. Every page on the docs site keeps its URL.

| Was | Now |
|---|---|
| `NN-slug/` at the root | `chapters/part-PP/NN-slug/`, where `PP` is the part on the README's Level line |
| `assets/NN-slug.svg` | `chapters/part-PP/NN-slug/diagram.svg` |
| `START_HERE.md`, `STUDY_PLAN.md`, `CHEATSHEET.md`, `GLOSSARY.md`, `COMPANY_MAPPING.md` | `docs/` |
| `quiz.ts`, `mutation-baseline.json` | `scripts/` |

- Each part folder has a README listing its chapters, and `chapters/README.md` lists the 26 parts. The docs site publishes them as `/part-PP/`; every other page keeps its old address.
- Demo commands change path (`npx tsx chapters/part-01/01-debounce-throttle/demo.ts`); `npm run demo -- 01` works as before.
- Every relative link, import and solutions-branch link is rewritten for the new paths. GitHub file links from outside the repo to the old paths stop resolving; links to the repo root and the docs site are unaffected.
- `scripts/paths.ts` is the one place that lists chapters; the checks, site build, flashcards, quiz, mutation run and demo runner all use it.
- `npm run check:contract` fails when a chapter's folder and its Level line name different parts. `npm run new:chapter -- NN slug --part PP` creates the folder and its `diagram.svg` in the right part.
- `npm run quiz -- --level L5` now finds the levels of chapters 100-143, which it used to treat as L3.

## v2.8.0

Rebuilt foundations: chapters 01-41 each gain a third comparison and new interview questions. Counts are unchanged: 143 chapters in 26 parts, 38 mocks, 572 quiz questions and 1144 flashcards.

- Each of chapters 01-41 adds a third comparison to its model, shown as a new `[3/3]` table in the demo with a third RESULT line and covered by a hand-computed unit test. A few examples: chapter 22 runs six attack strings through five output contexts under four escaping approaches, 36 embeds a third-party widget six ways and counts what hostile code inside it can do, 37 prices loading federated remotes at runtime against one build, 39 measures f32 and u32 summation error on 1,000,000 prices, and 41 compares the main-thread cost of a theme switch with color transitions and with a View Transition.
- Each of those READMEs explains the comparison with the demo's numbers, adds a trade-offs paragraph and extends Model limits with what the new comparison leaves out.
- All 328 interview questions in chapters 01-41 are rewritten around the new numbers and the chapter's challenges, each with a hint and a follow-up. The flashcard decks are regenerated to match.
- Chapter numbers, challenge APIs and quiz questions are unchanged.

## v2.7.0

Security architecture and trust: 143 chapters in 26 parts, 38 mocks, 572 quiz questions and 1144 flashcards.

- Part 26, security architecture and trust: 136 threat modeling a frontend, 137 browser extensions, 138 agentic browsers on your site, 139 FedCM and federated sign-in, 140 post-quantum cryptography for web apps, 141 security headers as code, 142 fraud signals without fingerprinting, 143 authorization in sync engines. Each has a deterministic demo, a seeded property test, two challenges with reference solutions, eight interview questions and four quiz questions, and links primary sources that were checked to load.
- Mocks 37 (secure messaging and files for a regulated enterprise) and 38 (a ticketing marketplace on sale day), with Senior, Staff and Principal expectations.
- Worked ADR 0014 (devices hold only the rows their user may read, and revocation removes them). It passes the chapter 84 ADR linter.
- `concepts.json` gains a "Security architecture and trust" category. Eight glossary entries: abuse case, card testing, externally_connectable, FedCM, harvest now decrypt later, key lease, Private State Tokens and report-only CSP.
- Study plan week 22, a Security architecture track and short track, and five goal rows in the README.

## v2.6.0

Frontend cybersecurity: 135 chapters in 25 parts, 36 mocks, 540 quiz questions and 1080 flashcards.

- Part 25, frontend cybersecurity: 128 XS-Leaks and side channels, 129 DOM XSS, gadgets and sanitizers, 130 clickjacking and UI redressing, 131 session theft and device-bound sessions, 132 hosting untrusted content, 133 account takeover and abuse defense, 134 package publishing and build provenance, 135 browser incident response. Each has a deterministic demo, a seeded property test, two challenges with reference solutions, eight interview questions and four quiz questions, and links primary sources that were checked to load.
- Mocks 35 (a secure document collaboration suite) and 36 (online banking for a retail bank), with Senior, Staff and Principal expectations.
- Worked ADR 0013 (sessions live behind a backend for frontend, bound to the device where browsers allow it, with step-up instead of sign-outs). It passes the chapter 84 ADR linter.
- `concepts.json` gains a "Frontend cybersecurity" category. Nine glossary entries: Clear-Site-Data, credential stuffing, DBSC, DOM clobbering, double-clickjacking, DPoP, Fetch Metadata, trusted publishing and XS-Leaks.
- Study plan week 21, a Frontend security track and short track, and four goal rows in the README.
- Review of all chapters: production paragraphs added to chapters 06, 08, 12, 13, 15, 16, 19, 22, 23 and 24; 30 duplicate source bullets removed from chapters 15-24; 495 chapter references in Go further sections are now links; forward links into Part 25 from chapters 22, 23, 24, 32, 36, 74 and 75; chapter 74 cites SLSA v1.1 instead of the retired v1.0; chapter 36's cookie partitioning hint is corrected; all 1,021 external links load.
- The README links The Frontend Casebook, interactive case studies by the same author (PR #22).

## v2.5.0

Regulated enterprise frontends: 127 chapters in 24 parts, 34 mocks, 508 quiz questions and 1016 flashcards.

- Part 24, regulated enterprise frontends: 120 SSO, SCIM and deprovisioning, 121 audit logs and support access, 122 bulk imports and operations, 123 payment pages and script integrity, 124 embeddable widgets, 125 end-to-end encryption in web apps, 126 accessibility compliance at scale, 127 data residency in the frontend. Each has a deterministic demo, a seeded property test, two challenges with reference solutions, eight interview questions and four quiz questions, and links production sources that were checked to load.
- Mocks 33 (an HR and payroll admin console) and 34 (an embedded checkout platform), with Senior, Staff and Principal expectations.
- Worked ADR 0012 (enterprise tenants are provisioned by SCIM, and deactivation revokes sessions, tokens and open tabs at once). It passes the chapter 84 ADR linter.
- `concepts.json` gains a "Regulated enterprise frontends" category. Six glossary entries: Accessibility Conformance Report, CHIPS, data residency, Integrity-Policy, MLS and SCIM.
- Study plan week 20, a Regulated enterprise track and short track.
- The chapter 91 property test gets a 20 second timeout, so a busy machine does not fail it.

## v2.4.0

Agents in the enterprise: 119 chapters in 23 parts, 32 mocks, 476 quiz questions and 952 flashcards.

- Part 23, agents in the enterprise: 114 agent payments and mandates, 115 recognizing agent traffic, 116 agent memory, 117 running generated code safely, 118 AI disclosure and content provenance, 119 codebases agents can change. Each has a deterministic demo, a seeded property test, two challenges with reference solutions, eight interview questions and four quiz questions, and links production sources that were checked to load.
- Mocks 31 (agent checkout for a retailer) and 32 (an AI image studio for a brand team), with Senior, Staff and Principal expectations.
- Worked ADR 0011 (shopping agents are admitted by verified signature and pay through a checkout API with single-use mandates). It passes the chapter 84 ADR linter.
- Refreshed chapters: 62 (Temporal reached Stage 4; ship against it with a polyfill where a browser lacks it), 34 (MessageFormat 2 and the Stage 1 `Intl.MessageFormat` proposal), 21 (customizable select with `appearance: base-select` as progressive enhancement).
- `concepts.json` gains an "Agents in the enterprise" category; 633 concepts in all. Six glossary entries: AGENTS.md, C2PA content credentials, flaky test, mandate, opaque origin and Web Bot Auth.
- Study plan week 19, an Agents in the enterprise track and short track.
- The two slowest chapter 106 tests get a 20 second timeout, so a busy machine does not fail them.

## v2.3.1

An editing pass over the prose in all 113 chapters, 30 mocks, 4 designs, the architecture kit and the top-level docs, to read less like generated text. No model, number, question or check changed.

- Dashes in prose are gone: 1,710 list labels such as `[link](url) — description` now use a colon, 18 headings use a colon, 152 number ranges use a hyphen and 3 linked ranges use "to". Code, commands, link targets and demo output are unchanged.
- 59 lines that used a dash mid-sentence or in a table were rewritten, most of them interview questions in the form `X — Y?` and chapter taglines.
- 18 sentences with stock phrases or staged contrasts were rewritten ("quietly", "seamless", "unlocks", "leverage", "the hard part is", "a loop, not a step"), and 41 curly quotes were straightened.

## v2.3.0

AI product engineering: 113 chapters in 22 parts, 30 mocks, 452 quiz questions and 904 flashcards.

- Part 22, AI product engineering: 105 context engineering and prompt caching, 106 permission-aware retrieval and citations, 107 reviewing AI edits, 108 apps that agents can use, 109 delegated authority for agents, 110 background agents and durable runs, 111 the model gateway, 112 models in the browser, 113 releasing prompt and model changes. Each has a deterministic demo, a seeded property test, two challenges with reference solutions, eight interview questions and four quiz questions, and links production sources that were checked to load.
- Mocks 28 (an enterprise AI search assistant), 29 (an AI editor for documents and code) and 30 (an agent that buys and books for people), with Senior, Staff and Principal expectations.
- Labs: chapter 108 checks accessible names in the accessibility tree and reports which built-in AI and agent APIs each engine exposes; chapter 111 checks that a compressing proxy holds server-sent events back until it flushes. Both run on Chromium, Firefox and WebKit.
- Worked ADR 0010 (agents act with exchanged, down-scoped tokens and approvals for consequential actions, never the person's own token). It passes the chapter 84 ADR linter.
- `concepts.json` gains an "AI product engineering" category; 597 concepts in all. Eleven glossary entries: built-in AI APIs, Cohen's kappa, durable execution, HTTP message signatures, LLM-as-a-judge, model gateway, paired evaluation, prompt caching, three-way merge, token bucket and token exchange.
- Study plan week 18, an AI product track and an AI product engineering short track.

## v2.2.0

Enterprise application architecture: 104 chapters in 21 parts, 27 mocks, 416 quiz questions and 832 flashcards.

- Part 21, enterprise application architecture: 96 authorization in the UI, 97 multi-tenant SaaS front ends, 98 metadata-driven applications, 99 sync engines and client databases, 100 coordination across tabs, 101 formula engines and incremental recalculation, 102 dashboard query orchestration, 103 node graph editors and workflow builders, 104 desktop shells and long-lived clients. Each has a deterministic demo, a seeded property test, two challenges with reference solutions, eight interview questions and four quiz questions, and links production sources that were checked to load.
- Mocks 25 (an issue tracker that feels instant), 26 (a self-serve analytics dashboard builder) and 27 (a visual workflow and agent builder), with Senior, Staff and Principal expectations.
- Labs: chapter 99 checks IndexedDB transaction order and atomicity; chapter 100 checks Web Locks queueing, `steal` and release when a tab closes, and BroadcastChannel delivery. Both run on Chromium, Firefox and WebKit.
- Worked ADRs 0008 (a sync engine and local database instead of a query cache) and 0009 (a relationship-based permission service with consistency tokens instead of role checks in the client). Both pass the chapter 84 ADR linter.
- The chapter tools accept three-digit chapter numbers and parts up to 29.
- `concepts.json` gains an "Enterprise application architecture" category; 543 concepts in all. Twelve glossary entries: relationship-based access control, consistency tokens, entitlements, capability negotiation, sync engines, rebasing, Web Locks, incremental recalculation, Apache Arrow, cross-filtering, the barycenter heuristic and context isolation.
- Study plan week 17, an Enterprise track and an enterprise applications short track.

## v2.1.0

Agentic AI interfaces: 95 chapters in 20 parts, 24 mocks, 380 quiz questions and 760 flashcards.

- Part 20, agentic AI interfaces: 87 streaming LLM output, 88 the AG-UI event protocol, 89 tool calls and human in the loop, 90 generative UI, 91 shared agent state, 92 agent UI security and evals, 93 the agent protocol landscape (MCP, MCP Apps, A2A, A2UI and AG-UI), 94 agent observability and cost, 95 voice and realtime agents. Each chapter teaches the general pattern, then maps it onto AG-UI 1.0's event names and rules, checked against docs.ag-ui.com, with no SDK dependency. Each has a deterministic demo, a seeded property test, two challenges with reference solutions, eight interview questions and four quiz questions.
- Mocks 23 (an AI copilot panel inside a product) and 24 (a console for operating many agents), with Senior, Staff and Principal expectations.
- Labs: chapter 87 checks EventSource parsing and reconnection, streamed `fetch` and abort; chapter 93 checks iframe `postMessage` origins, source windows and the message contract. Both run on Chromium, Firefox and WebKit. The determinism check now skips `*.spec.ts` files, because labs talk to real servers.
- Worked ADR 0007: AG-UI as the event protocol between agents and the app, against a bespoke stream per team. It passes the chapter 84 ADR linter.
- `concepts.json` gains an "Agentic AI & AG-UI" category; 489 concepts in all. Ten glossary entries: AG-UI, MCP, MCP Apps, A2A, generative UI, indirect prompt injection, tool calls, token usage accounting, jitter buffers and barge-in.
- Study plan week 16, an Agentic track and an agentic AI short track. The README and `llms.txt` link the docs site.

## v2.0.0

Architect Edition complete: 86 chapters in 19 parts, 22 mocks, 344 quiz questions and 688 flashcards.

- Every chapter now carries a `Level` line (L3 Senior to L6 Staff/Principal), the chapters it builds on, and a **Model limits** line in its trade-offs; chapters 01-41 gained them in this release.
- Every chapter has a seeded property test. The 31 chapters that lacked one gained it, and the contract now fails a chapter without one, without its diagram, or under 750 words.
- The new property tests found two bugs, now fixed. Chapter 13: a cache hit did not abort the search already in flight, so an older, slower response could paint over the cached result. Chapter 38: the visible-cell range was computed from the viewport size alone and could miss the last partly visible row or column; it now ends at the cell holding the last visible pixel.
- Glossary rewritten: 99 terms of two to four sentences each, linked to their chapters. Cheat sheet rebuilt with five columns (idea, trade-off, demo number, the question it answers) for all 86 chapters.
- Study plan organised as three tracks: Foundations (01-41), Architect (42-71) and Staff (72-86 plus the architecture kit). Company mapping covers mocks 12-22.
- Quiz questions and flashcards are tagged by level and difficulty (`npm run quiz -- --level L5`); flashcards also ship as an Anki import file with stable note ids.
- A static docs site built from the Markdown, with the quiz and flashcards in the browser, deploys to GitHub Pages from `main`.
- Tag pushes now create the GitHub release from this changelog. A weekly job checks every external link and opens an issue when one breaks; a nightly, non-blocking job runs mutation testing on `lib/` and six rotating chapters against a per-file baseline.
- Fidelity audit: every demo number quoted in the cheat sheet appears in that chapter's demo output; all 613 external links returned 200 on 11 December 2026.

## v1.9.0

- Part 19, architecture leadership (Architect Edition): 84 decision frameworks and ADRs, 85 tech debt and ROI, 86 team topology and ownership. Each has a deterministic demo, a seeded property test, two challenges with reference solutions, eight interview questions and four quiz questions.
- The architecture kit is complete: a 25-question review checklist, a capacity and cost worksheet, a fitness-function catalogue, a postmortem template, and six worked ADRs (rendering strategy, state and data layer, microfrontends or not, build and monorepo, auth and session, design-token strategy) that quote the chapter demos for their numbers. Every worked ADR passes the chapter 84 ADR linter.
- `concepts.json` gains a "Decision-making & leadership" category; 435 concepts in all.
- Study plan week 15 and an architecture leadership short track.

## v1.8.0

- Part 18, advanced rendering and delivery (Architect Edition): 78 animation pipeline, 79 server components and islands, 80 prefetch, prerender and the back/forward cache, 81 CDN and edge architecture, 82 HTTP transport and prioritization, 83 adaptive loading and device tiers. Each has a deterministic demo, a seeded property test, two challenges with reference solutions, eight interview questions and four quiz questions.
- Cross-engine labs (T8): every lab runs on Chromium, Firefox and WebKit, locally and in a per-engine CI matrix. Five new labs check browser-dependent claims from chapters 69 (shadow DOM scoping and event retargeting), 72 (CORS and preflights), 77 (COOP and COEP isolation), 82 (`fetchpriority`) and 83 (which engines expose device memory and network information), using real `node:http` servers for header-driven checks.
- `concepts.json` gains a "Rendering & delivery performance" category; 417 concepts in all.
- Study plan week 14 and an advanced rendering and delivery short track.

## v1.7.0

- Part 17, security, identity and privacy (Architect Edition): 72 CORS and preflight, 73 OAuth, OIDC and PKCE for SPAs, 74 supply chain and third-party scripts, 75 WebAuthn and passkeys, 76 privacy and consent architecture, 77 cross-origin isolation. Each has a deterministic demo, a seeded property test, two challenges with reference solutions, eight interview questions and four quiz questions.
- Mock 22: sign-in and session handling across SPA and SSR, with level expectations.
- `concepts.json` gains a "Security, identity & privacy" category; 381 concepts in all.
- Study plan week 13 and a security, identity and privacy short track.

## v1.6.0

- Part 16, platform architecture (Architect Edition): 64 module graph and tree shaking, 65 monorepo and build caching, 66 dependency graph health, 67 migration strategies, 68 component API design, 69 web components and shadow DOM, 70 CSS architecture at scale, 71 plugin and extension architecture. Each has a deterministic demo, a seeded property test, two challenges with reference solutions, eight interview questions and four quiz questions.
- Mocks 20 and 21: a microfrontend platform for 20 teams, and the front-end architecture for a 200-engineer organization, each with level expectations.
- `architecture-kit/` starts with ADR, RFC and migration-plan templates.
- `concepts.json` gains a "Platform architecture" category; 345 concepts in all.
- Study plan week 12 and a platform architecture short track.

## v1.5.0

- Part 15, collaboration, editors and media (Architect Edition): 57 CRDT and OT basics, 58 rich-text document model, 59 scene graph and canvas editor, 60 adaptive bitrate and media pipeline, 61 time-series downsampling and charts, 62 calendar layout and time, 63 map tiles and spatial rendering. Each has a deterministic demo, a seeded property test, two challenges with reference solutions, eight interview questions and four quiz questions.
- Mocks 15 to 19: a collaborative document editor, a whiteboard or design tool, a video streaming UI, an email client and a calendar application, each with level expectations.
- `concepts.json` gains a "Collaboration, editors & media" category; 297 concepts in all.
- Study plan week 11 and a collaboration and media short track.

## v1.4.0

- Part 14, delivery and reliability (Architect Edition): 49 deployment skew and versioning, 50 feature flags and rollouts, 51 experimentation and metrics, 52 frontend observability, 53 client resilience patterns, 54 testing architecture, 55 performance regression and budgets, 56 SLOs and error budgets. Each has a deterministic demo, a seeded property test, two challenges with reference solutions, eight interview questions and four quiz questions.
- Mock 13: design an analytics and telemetry SDK. Mock 14: design a feature-flag and experiment client. Both include level expectations.
- `concepts.json` gains a "Delivery, release & reliability" category; 260 concepts in all.
- Study plan week 10 and a delivery and reliability short track.

## v1.3.0

- Part 13, client state and data (Architect Edition): 42 state taxonomy and ownership, 43 reactivity models, 44 state machines and statecharts, 45 forms and validation, 46 query cache and invalidation, 47 API styles and BFF, 48 URL state and deep linking. Each has a deterministic demo, a seeded property test, two challenges, eight interview questions and four quiz questions.
- Reference solutions for every challenge on the `solutions` branch, checked by their own workflow on Ubuntu and Windows; every chapter README links to its solutions.
- `interviews/LEVELS.md`: what a Senior, Staff and Principal answer adds at each interview step. Every mock now ends with level expectations.
- Mock 12: design a faceted product listing page.
- `npm run new:chapter` scaffolds a chapter; `npm run progress` shows which challenges you have solved.
- New CI checks: `check:determinism` (no wall-clock or random APIs, every demo prints the same output twice under different time zones and locales) and `check:concepts` (`concepts.json` maps 228 concepts to the chapters that teach them).
- Contract v2: chapters from 42 need a `Level` line, a `Model limits` line and no scaffold markers; counts scale with the chapter folders.

## v1.2.0

- Contract checker (`npm run check:contract`): every chapter README, the flashcards, the quiz and all 11 mocks are checked against the curriculum rules in CI.
- Chapters 01-41 now each carry at least three primary-source links, at least four red flags, challenges that name their APIs, and eight interview questions with a hint and a follow-up. Chapters 25-41 got full problem, how-it-works and trade-off prose.
- Flashcards are generated from those hints and follow-ups, in a single `flashcards/frontend-design-mastery.tsv`.
- The quiz is 164 chapter-specific questions with correct answers spread evenly across the four slots.
- All 11 mocks are full scripts with estimates, endpoints, component trees, deep dives that quote chapter demo numbers, accessibility and security notes.
- Designs 01 and 04 compose the real chapters; design 04's rapid-toggle aborts are now real aborted requests.
- Challenge guard fails when any single challenge file passes; import allowlist enforced in CI; chapter 26's demo uses the seeded RNG.

## v1.1.0

- Banner and per-chapter diagrams for all 41 chapters and the 4 designs.
- Playwright labs for chapters 04, 18, 20, 24 and 32 (soft checks, never block CI).
- macOS daily workflow.

## v1.0.1

- Four runnable designs: typeahead, news feed, data grid, notifications.
- Eleven interview mocks, a 164-question quiz and 328 flashcards.

## v1.0.0

- All 41 chapters: Parts 1-6 (browser scheduling, client data, interaction, performance and accessibility, security, app architecture and realtime) and Parts 7-12 (React models, offline, i18n, microfrontends, graphics, design tokens).
- Demo checker tolerates Windows CRLF; demos run through the local `tsx` CLI so Windows CI passes.

## v0.1.0

- First public release: chapters 01, 07 and 11, START_HERE, the README demo-output checker, the challenges-must-fail check and CI.
- SEO-ready project README.
