# Changelog

## v1.2.0

- Contract checker (`npm run check:contract`): every chapter README, the flashcards, the quiz and all 11 mocks are checked against the curriculum rules in CI.
- Chapters 01–41 now each carry at least three primary-source links, at least four red flags, challenges that name their APIs, and eight interview questions with a hint and a follow-up. Chapters 25–41 got full problem, how-it-works and trade-off prose.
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

- All 41 chapters: Parts 1–6 (browser scheduling, client data, interaction, performance and accessibility, security, app architecture and realtime) and Parts 7–12 (React models, offline, i18n, microfrontends, graphics, design tokens).
- Demo checker tolerates Windows CRLF; demos run through the local `tsx` CLI so Windows CI passes.

## v0.1.0

- First public release: chapters 01, 07 and 11, START_HERE, the README demo-output checker, the challenges-must-fail check and CI.
- SEO-ready project README.
