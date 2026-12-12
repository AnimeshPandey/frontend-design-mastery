# Mock interviews

Practice the SDM-shaped **45-minute** frontend system design loop. Every mock links back to runnable chapter demos, so quote numbers you ran yourself.

## Levels

Every mock ends with **Level expectations**: what a Senior, Staff and Principal answer adds to the same prompt. The rubric, with green and red signals per interview step, is in [LEVELS.md](LEVELS.md).

## Time box (every mock)

| Step | Minutes | Must show |
|------|---------|-----------|
| Clarify | 5 | Device class, offline, a11y, realtime, i18n |
| Estimate | 5 | DOM nodes, requests/min, JS KB, memory |
| API & client model | 5 | Endpoints + entities + cache keys |
| High-level / component tree | 10 | Boxes + data flow |
| Deep dives | 15 | Cite chapter demos by number |
| Wrap | 5 | Bottlenecks, a11y, security, metrics |

## Clarifying-question bank

**Product / scope:** mobile vs desktop, offline, realtime, i18n/RTL, SEO/SSR, admin vs consumer.

**Constraints:** low-end devices, INP/LCP budgets, third-party scripts, browser matrix.

**Data:** list sizes (10² vs 10⁵), read/write ratio, media-heavy.

**Abuse / safety:** user HTML, cookie vs token auth, client rate limits.

## Client-cost toolkit

- **DOM:** visible rows × nodes/row; flag > ~1-2k interactive nodes without virtualization.
- **Network:** keystrokes × debounce; feed pages × scroll rate.
- **Main thread:** anything > 50ms is a long task.
- **Memory:** entities × bytes; warn on unbounded caches.

## Index

| # | Prompt | Chapters |
|---|--------|----------|
| 01 | [Design autocomplete](01-typeahead.md) | 01, 07, 08, 09, 13, 14 |
| 02 | [Design infinite news feed](02-news-feed.md) | 09, 10, 11, 12, 18 |
| 03 | [Design photo gallery/lightbox](03-photo-gallery.md) | 11, 14, 17, 18 |
| 04 | [Design notifications panel](04-notifications.md) | 01, 08, 10, 21 |
| 05 | [Design spreadsheet/data grid](05-data-grid.md) | 04, 05, 11, 14, 15 |
| 06 | [Design live metrics dashboard](06-live-dashboard.md) | 05, 07, 08, 09, 20, 28 |
| 07 | [Design multi-step checkout UI](07-checkout-form.md) | 08, 10, 15, 21, 23, 25 |
| 08 | [Design chat client UI](08-chat-client.md) | 08, 09, 10, 12, 14, 21, 28 |
| 09 | [Design resumable file uploader](09-file-uploader.md) | 05, 08, 10, 20, 22, 27 |
| 10 | [Design e-commerce product page](10-product-page.md) | 06, 07, 17, 18, 20, 26 |
| 11 | [Design collaborative comments](11-collaborative-comments.md) | 08, 09, 10, 15, 23, 28 |
| 12 | [Design faceted product listing](12-faceted-search.md) | 12, 13, 18, 42, 46, 48 |
| 13 | [Design an analytics and telemetry SDK](13-analytics-sdk.md) | 01, 20, 28, 33, 52 |
| 14 | [Design a feature-flag and experiment client](14-feature-flag-client.md) | 26, 49, 50, 51 |
| 15 | [Design a collaborative document editor](15-collaborative-editor.md) | 15, 28, 33, 57, 58 |
| 16 | [Design a whiteboard or design tool](16-whiteboard-design-tool.md) | 15, 28, 38, 57, 59 |
| 17 | [Design a video streaming UI](17-video-player.md) | 17, 18, 21, 60 |
| 18 | [Design an email client](18-email-client.md) | 11, 12, 14, 33, 45, 46 |
| 19 | [Design a calendar application](19-calendar-app.md) | 11, 33, 46, 62 |
| 20 | [Design a microfrontend platform for 20 teams](20-microfrontend-platform.md) | 36, 37, 49, 64, 65, 66, 67, 68 |
| 21 | [Plan the front-end architecture for a 200-engineer organization](21-frontend-platform-org.md) | 52, 54, 55, 56, 65, 66, 67, 68 |
| 22 | [Design sign-in and session handling across SPA and SSR](22-auth-and-session.md) | 23, 26, 72, 73, 75 |
| 23 | [Design an AI copilot panel inside a product](23-ai-copilot-panel.md) | 87, 88, 89, 90, 91, 92 |
| 24 | [Design a console for operating many AI agents](24-multi-agent-console.md) | 88, 91, 92, 93, 94 |
| 25 | [Design an issue tracker that feels instant](25-instant-issue-tracker.md) | 96, 97, 98, 99, 100 |
| 26 | [Design a self-serve analytics dashboard builder](26-dashboard-builder.md) | 61, 96, 97, 101, 102 |
| 27 | [Design a visual workflow and agent builder](27-workflow-agent-builder.md) | 88, 89, 92, 98, 103 |
| 28 | [Design an enterprise AI search assistant](28-enterprise-ai-search.md) | 96, 105, 106, 111 |
| 29 | [Design an AI editor for documents and code](29-ai-document-and-code-editor.md) | 105, 107, 113 |
| 30 | [Design an agent that buys and books for people](30-agent-that-buys-and-books.md) | 108, 109, 110 |
| 31 | [Design agent checkout for a retailer](31-agent-checkout-for-a-retailer.md) | 114, 115, 109 |
| 32 | [Design an AI image studio for a brand team](32-ai-image-studio-for-a-brand-team.md) | 117, 118, 113 |
| 33 | [Design an HR and payroll admin console](33-hr-and-payroll-admin-console.md) | 120, 121, 122, 126 |
| 34 | [Design an embedded checkout platform](34-embedded-checkout-platform.md) | 123, 124, 127 |
| 35 | [Design a secure document collaboration suite](35-secure-document-collaboration-suite.md) | 128, 129, 132, 135 |
| 36 | [Design online banking for a retail bank](36-online-banking-for-a-retail-bank.md) | 130, 131, 133, 134 |
| 37 | [Design secure messaging and files for a regulated enterprise](37-secure-messaging-for-a-regulated-enterprise.md) | 136, 140, 141, 143 |
| 38 | [Design a ticketing marketplace for sale day](38-ticketing-marketplace-on-sale-day.md) | 137, 138, 139, 142 |

## Red-flag bank

- No `AbortController` / ignoring stale responses
- Virtualization skipped for 100k rows
- CLS shrug ("images will load")
- JWT in `localStorage`
- Missing focus restore after modal/lightbox
- `await` in a loop creating waterfalls
- Debounce on Pay / destructive buttons
- Mounting every notification event into a live region
- Claiming OT/CRDT without a sync story
