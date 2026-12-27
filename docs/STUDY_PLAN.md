# Study plan (25 weeks, twelve tracks)

| Track | Level | Weeks | Chapters | Mocks | Finish when you can |
|---|---|---|---|---|---|
| **Foundations** | L3 Senior | 1-8 | 01-41 (Parts 1-12) | 01-11 | explain every demo number in [CHEATSHEET.md](CHEATSHEET.md) and pass `npm run quiz -- --level L3` |
| **Architect** | L4-L5 | 9-12 | 42-71 (Parts 13-16) | 12-17, 20 | run a 45-minute mock at the Staff bar in [LEVELS.md](../interviews/LEVELS.md) |
| **Staff** | L5-L6 | 13-15 | 72-86 (Parts 17-19) plus the [architecture kit](../architecture-kit/) | 18, 19, 21, 22 | write an ADR that passes the chapter 84 lint and defend it in a review |
| **Agentic** | L4-L6 | 16 | 87-95 (Part 20) plus [ADR 0007](../architecture-kit/worked-adrs/0007-agent-ui-protocol.md) | 23, 24 | run mock 23 at the Staff bar and explain, with demo numbers, why ADR 0007 chose AG-UI |
| **Enterprise** | L5-L6 | 17 | 96-104 (Part 21) plus [ADR 0008](../architecture-kit/worked-adrs/0008-sync-engine-for-the-issue-tracker.md) and [ADR 0009](../architecture-kit/worked-adrs/0009-relationship-based-permissions.md) | 25, 26, 27 | run mock 25 at the Staff bar and defend ADR 0008's sync engine with demo numbers |
| **AI product** | L5-L6 | 18 | 105-113 (Part 22) plus [ADR 0010](../architecture-kit/worked-adrs/0010-delegated-authority-for-agents.md) | 28, 29, 30 | run mock 30 at the Staff bar and defend ADR 0010's token exchange with demo numbers |
| **Agents in the enterprise** | L5-L6 | 19 | 114-119 (Part 23) plus [ADR 0011](../architecture-kit/worked-adrs/0011-admitting-agent-traffic-and-payments.md) | 31, 32 | run mock 31 at the Staff bar and defend ADR 0011's mandate checks with demo numbers |
| **Regulated enterprise** | L5-L6 | 20 | 120-127 (Part 24) plus [ADR 0012](../architecture-kit/worked-adrs/0012-identity-lifecycle-for-enterprise-tenants.md) | 33, 34 | run mock 33 at the Staff bar and defend ADR 0012's revocation design with demo numbers |
| **Frontend security** | L6 | 21 | 128-135 (Part 25) plus [ADR 0013](../architecture-kit/worked-adrs/0013-session-architecture-against-theft.md) | 35, 36 | run mock 36 at the Staff bar and defend ADR 0013's session design with demo numbers |
| **Security architecture** | L6 | 22 | 136-143 (Part 26) plus [ADR 0014](../architecture-kit/worked-adrs/0014-devices-hold-only-what-their-user-may-read.md) | 37, 38 | run mock 37 at the Staff bar and defend ADR 0014's rules for data on devices with demo numbers |
| **TypeScript** | L4-L6 | 23-24 | 144-151 (Part 27) | none yet | pass all sixteen Part 27 challenges, say which of the chapter 146 bugs still compile, and plan an upgrade to TypeScript 7 |
| **Build it yourself** | L4-L5 | 25 | 152-157 (Part 28) | none yet | write each of the six primitives from memory and pass all twelve Part 28 challenges |

Each track assumes the one before it; the Agentic track needs only Foundations and can run alongside the others, the Enterprise track needs Foundations and Architect, the AI product track needs Foundations and Agentic, the Agents in the enterprise track needs AI product, the Regulated enterprise track needs Enterprise, the Frontend security track needs Regulated enterprise, and the Security architecture track needs Frontend security; the TypeScript track needs only Foundations and Architect. Already senior? Skim weeks 1-8 with the cheat sheet and start at week 9.

Daily loop: predict → `npm run demo -- NN` → tests → challenges → interview Qs aloud → optional Anki: import `flashcards/frontend-design-mastery.anki.txt` (File → Import), then filter by `difficulty::easy` … `difficulty::expert`.

**Daily budget:** 1-2 hours; mock and design days run 2-3 hours. A mock may cite chapters you have not reached yet as preview items; day 35 revisits them.

## Week 1: Scheduling + HTTP mental model

| Day | Unit |
|-----|------|
| 1 | [01 debounce-throttle](../chapters/part-01/01-debounce-throttle/) |
| 2 | [02 event-loop](../chapters/part-01/02-event-loop/) |
| 3 | [03 critical-rendering-path](../chapters/part-01/03-critical-rendering-path/) |
| 4 | [04 layout-thrashing](../chapters/part-01/04-layout-thrashing/) |
| 5 | [05 long-tasks-and-yield](../chapters/part-01/05-long-tasks-and-yield/) |
| 6 | [06 http-cache-headers](../chapters/part-02/06-http-cache-headers/) |
| 7 | Quiz Part 1 (`npm run quiz -- 01` … `06`) + [CHEATSHEET](CHEATSHEET.md) rows 01-06 |

## Week 2: Data + typeahead mastery

| Day | Unit |
|-----|------|
| 8 | [07 request-waterfalls](../chapters/part-02/07-request-waterfalls/) |
| 9 | [08 abort-races-and-stale](../chapters/part-02/08-abort-races-and-stale/) |
| 10 | [09 normalized-cache](../chapters/part-02/09-normalized-cache/) |
| 11 | [10 optimistic-ui](../chapters/part-02/10-optimistic-ui/) |
| 12 | [13 typeahead](../chapters/part-03/13-typeahead/) |
| 13 | [11 virtualized-list](../chapters/part-03/11-virtualized-list/) |
| 14 | [Mock 01](../interviews/01-typeahead.md) + [Design 01](../designs/01-typeahead/) |

## Week 3: Interaction + media

| Day | Unit |
|-----|------|
| 15 | [12 infinite-scroll](../chapters/part-03/12-infinite-scroll/) |
| 16 | [14 selection-and-focus](../chapters/part-03/14-selection-and-focus/) |
| 17 | [15 undo-redo](../chapters/part-03/15-undo-redo/) |
| 18 | [16 drag-drop-reorder](../chapters/part-03/16-drag-drop-reorder/) |
| 19 | [17 code-splitting](../chapters/part-04/17-code-splitting/) |
| 20 | [18 images-and-cls](../chapters/part-04/18-images-and-cls/) |
| 21 | Mocks [02](../interviews/02-news-feed.md) + [03](../interviews/03-photo-gallery.md); [Design 02](../designs/02-news-feed/) |

## Week 4: Perf, a11y, security

| Day | Unit |
|-----|------|
| 22 | [19 memory-leaks](../chapters/part-04/19-memory-leaks/) |
| 23 | [20 web-vitals](../chapters/part-04/20-web-vitals/) |
| 24 | [21 accessible-patterns](../chapters/part-04/21-accessible-patterns/) |
| 25 | [22 xss-safe-html](../chapters/part-05/22-xss-safe-html/) |
| 26 | [23 tokens-and-storage](../chapters/part-05/23-tokens-and-storage/) |
| 27 | [24 csp-and-trusted-types](../chapters/part-05/24-csp-and-trusted-types/) |
| 28 | Mock [05](../interviews/05-data-grid.md); [Design 03](../designs/03-data-grid/) |

## Week 5: App architecture & realtime

| Day | Unit |
|-----|------|
| 29 | [25 client-routing](../chapters/part-06/25-client-routing/) |
| 30 | [26 ssr-hydration](../chapters/part-06/26-ssr-hydration/) |
| 31 | [27 web-workers](../chapters/part-06/27-web-workers/) |
| 32 | [28 realtime-transport](../chapters/part-06/28-realtime-transport/) |
| 33 | Mock [06](../interviews/06-live-dashboard.md) + [10](../interviews/10-product-page.md) |
| 34 | Mocks [08](../interviews/08-chat-client.md) + [11](../interviews/11-collaborative-comments.md); [Design 04](../designs/04-notifications/) |
| 35 | Mocks [04](../interviews/04-notifications.md), [07](../interviews/07-checkout-form.md), [09](../interviews/09-file-uploader.md); `npm run quiz -- --all` |

## Weeks 6-8: Packs (Parts 7-12)

| Week | Chapters |
|------|----------|
| 6 | [29](../chapters/part-07/29-react-reconciliation-model/) to [31](../chapters/part-07/31-react-concurrent-model/) React models |
| 7 | [32](../chapters/part-08/32-service-worker-cache/) to [35](../chapters/part-09/35-rtl-reflow-layout/) offline + i18n/RTL |
| 8 | [36](../chapters/part-10/36-iframe-isolation/) to [41](../chapters/part-12/41-theming-runtime-cost/) MFE, graphics, tokens; flashcard catch-up; night-before [CHEATSHEET](CHEATSHEET.md) |

## Week 9: Client state and data (Part 13)

| Day | Unit |
|-----|------|
| 57 | [42 state-taxonomy-and-ownership](../chapters/part-13/42-state-taxonomy-and-ownership/) |
| 58 | [43 reactivity-models](../chapters/part-13/43-reactivity-models/) |
| 59 | [44 state-machines-and-statecharts](../chapters/part-13/44-state-machines-and-statecharts/) |
| 60 | [45 forms-and-validation](../chapters/part-13/45-forms-and-validation/) |
| 61 | [46 query-cache-and-invalidation](../chapters/part-13/46-query-cache-and-invalidation/) |
| 62 | [47 api-styles-and-bff](../chapters/part-13/47-api-styles-and-bff/) + [48 url-state-and-deep-linking](../chapters/part-13/48-url-state-and-deep-linking/) |
| 63 | Mock [12](../interviews/12-faceted-search.md), scored with [LEVELS.md](../interviews/LEVELS.md) |

## Week 10: Delivery and reliability (Part 14)

| Day | Unit |
|-----|------|
| 64 | [49 deployment-skew-and-versioning](../chapters/part-14/49-deployment-skew-and-versioning/) |
| 65 | [50 feature-flags-and-rollouts](../chapters/part-14/50-feature-flags-and-rollouts/) + [51 experimentation-and-metrics](../chapters/part-14/51-experimentation-and-metrics/) |
| 66 | [52 frontend-observability](../chapters/part-14/52-frontend-observability/) |
| 67 | [53 client-resilience-patterns](../chapters/part-14/53-client-resilience-patterns/) |
| 68 | [54 testing-architecture](../chapters/part-14/54-testing-architecture/) + [55 performance-regression-and-budgets](../chapters/part-14/55-performance-regression-and-budgets/) |
| 69 | [56 slos-and-error-budgets](../chapters/part-14/56-slos-and-error-budgets/) |
| 70 | Mocks [13](../interviews/13-analytics-sdk.md) and [14](../interviews/14-feature-flag-client.md), scored with [LEVELS.md](../interviews/LEVELS.md) |

## Week 11: Collaboration, editors and media (Part 15)

| Day | Unit |
|-----|------|
| 71 | [57 crdt-and-ot-basics](../chapters/part-15/57-crdt-and-ot-basics/) + [58 rich-text-document-model](../chapters/part-15/58-rich-text-document-model/) |
| 72 | [59 scene-graph-and-canvas-editor](../chapters/part-15/59-scene-graph-and-canvas-editor/) |
| 73 | [60 adaptive-bitrate-and-media-pipeline](../chapters/part-15/60-adaptive-bitrate-and-media-pipeline/) |
| 74 | [61 timeseries-downsampling-and-charts](../chapters/part-15/61-timeseries-downsampling-and-charts/) + [63 map-tiles-and-spatial-rendering](../chapters/part-15/63-map-tiles-and-spatial-rendering/) |
| 75 | [62 calendar-layout-and-time](../chapters/part-15/62-calendar-layout-and-time/) |
| 76 | Mocks [15](../interviews/15-collaborative-editor.md) and [16](../interviews/16-whiteboard-design-tool.md), scored with [LEVELS.md](../interviews/LEVELS.md) |
| 77 | Mocks [17](../interviews/17-video-player.md), [18](../interviews/18-email-client.md) and [19](../interviews/19-calendar-app.md) |

## Week 12: Platform architecture (Part 16)

| Day | Unit |
|-----|------|
| 78 | [64 module-graph-and-tree-shaking](../chapters/part-16/64-module-graph-and-tree-shaking/) + [65 monorepo-and-build-caching](../chapters/part-16/65-monorepo-and-build-caching/) |
| 79 | [66 dependency-graph-health](../chapters/part-16/66-dependency-graph-health/) + [67 migration-strategies](../chapters/part-16/67-migration-strategies/) |
| 80 | [68 component-api-design](../chapters/part-16/68-component-api-design/) + [69 web-components-and-shadow-dom](../chapters/part-16/69-web-components-and-shadow-dom/) |
| 81 | [70 css-architecture-at-scale](../chapters/part-16/70-css-architecture-at-scale/) + [71 plugin-and-extension-architecture](../chapters/part-16/71-plugin-and-extension-architecture/) |
| 82 | Mock [20](../interviews/20-microfrontend-platform.md), scored with [LEVELS.md](../interviews/LEVELS.md) |
| 83 | Mock [21](../interviews/21-frontend-platform-org.md), then draft an ADR with the [architecture kit](../architecture-kit/) |

## Week 13: Security, identity and privacy (Part 17)

| Day | Unit |
|-----|------|
| 84 | [72 cors-and-preflight](../chapters/part-17/72-cors-and-preflight/) |
| 85 | [73 oauth-oidc-pkce-for-spas](../chapters/part-17/73-oauth-oidc-pkce-for-spas/) |
| 86 | [75 webauthn-and-passkeys](../chapters/part-17/75-webauthn-and-passkeys/) |
| 87 | [74 supply-chain-and-third-party-scripts](../chapters/part-17/74-supply-chain-and-third-party-scripts/) + [76 privacy-and-consent-architecture](../chapters/part-17/76-privacy-and-consent-architecture/) |
| 88 | [77 cross-origin-isolation](../chapters/part-17/77-cross-origin-isolation/) |
| 89 | Mock [22](../interviews/22-auth-and-session.md), scored with [LEVELS.md](../interviews/LEVELS.md) |

## Week 14: Advanced rendering and delivery (Part 18)

| Day | Unit |
|-----|------|
| 90 | [78 animation-pipeline](../chapters/part-18/78-animation-pipeline/) |
| 91 | [79 rsc-and-islands](../chapters/part-18/79-rsc-and-islands/) |
| 92 | [80 prefetch-prerender-and-bfcache](../chapters/part-18/80-prefetch-prerender-and-bfcache/) |
| 93 | [81 cdn-and-edge-architecture](../chapters/part-18/81-cdn-and-edge-architecture/) |
| 94 | [82 http-transport-and-prioritization](../chapters/part-18/82-http-transport-and-prioritization/) |
| 95 | [83 adaptive-loading-and-device-tiers](../chapters/part-18/83-adaptive-loading-and-device-tiers/), then run the [labs](../labs/README.md) on all three engines |

## Week 15: Architecture leadership (Part 19)

| Day | Unit |
|-----|------|
| 96 | [84 decision-frameworks-and-adrs](../chapters/part-19/84-decision-frameworks-and-adrs/) |
| 97 | [85 tech-debt-and-roi](../chapters/part-19/85-tech-debt-and-roi/) |
| 98 | [86 team-topology-and-ownership](../chapters/part-19/86-team-topology-and-ownership/) |
| 99 | Read two [worked ADRs](../architecture-kit/README.md#worked-adrs) and the [review checklist](../architecture-kit/review-checklist.md) |
| 100 | Write an ADR for a decision in your own codebase with the [template](../architecture-kit/adr-template.md), and pick its [fitness function](../architecture-kit/fitness-functions.md) |

## Week 16: Agentic AI interfaces (Part 20)

| Day | Unit |
|-----|------|
| 101 | [87 streaming-llm-output](../chapters/part-20/87-streaming-llm-output/) |
| 102 | [88 ag-ui-event-protocol](../chapters/part-20/88-ag-ui-event-protocol/) |
| 103 | [89 tool-calls-and-human-in-the-loop](../chapters/part-20/89-tool-calls-and-human-in-the-loop/) |
| 104 | [90 generative-ui](../chapters/part-20/90-generative-ui/) |
| 105 | [91 shared-agent-state](../chapters/part-20/91-shared-agent-state/) |
| 106 | [92 agent-ui-security-and-evals](../chapters/part-20/92-agent-ui-security-and-evals/) |
| 107 | [93 agent-protocol-landscape](../chapters/part-20/93-agent-protocol-landscape/), then the chapter 87 and 93 [labs](../labs/README.md) |
| 108 | [94 agent-observability-and-cost](../chapters/part-20/94-agent-observability-and-cost/) |
| 109 | [95 voice-and-realtime-agents](../chapters/part-20/95-voice-and-realtime-agents/) |
| 110 | [Mock 23](../interviews/23-ai-copilot-panel.md) and [mock 24](../interviews/24-multi-agent-console.md), then read [ADR 0007](../architecture-kit/worked-adrs/0007-agent-ui-protocol.md) |

## Week 17: Enterprise application architecture (Part 21)

| Day | Unit |
|-----|------|
| 111 | [96 authorization-in-the-ui](../chapters/part-21/96-authorization-in-the-ui/) |
| 112 | [97 multi-tenant-saas-frontends](../chapters/part-21/97-multi-tenant-saas-frontends/) |
| 113 | [98 metadata-driven-applications](../chapters/part-21/98-metadata-driven-applications/) |
| 114 | [99 sync-engines-and-client-databases](../chapters/part-21/99-sync-engines-and-client-databases/), then its [lab](../labs/README.md) |
| 115 | [100 cross-tab-coordination](../chapters/part-21/100-cross-tab-coordination/), then its [lab](../labs/README.md) |
| 116 | [101 formula-engines-and-incremental-recalculation](../chapters/part-21/101-formula-engines-and-incremental-recalculation/) |
| 117 | [102 dashboard-query-orchestration](../chapters/part-21/102-dashboard-query-orchestration/) |
| 118 | [103 node-graph-editors-and-workflow-builders](../chapters/part-21/103-node-graph-editors-and-workflow-builders/) |
| 119 | [104 desktop-shells-and-long-lived-clients](../chapters/part-21/104-desktop-shells-and-long-lived-clients/) |
| 120 | [Mock 25](../interviews/25-instant-issue-tracker.md), [mock 26](../interviews/26-dashboard-builder.md) or [mock 27](../interviews/27-workflow-agent-builder.md), then read [ADR 0008](../architecture-kit/worked-adrs/0008-sync-engine-for-the-issue-tracker.md) and [ADR 0009](../architecture-kit/worked-adrs/0009-relationship-based-permissions.md) |

## Week 18: AI product engineering (Part 22)

| Day | Unit |
|-----|------|
| 121 | [105 context-engineering-and-prompt-caching](../chapters/part-22/105-context-engineering-and-prompt-caching/) |
| 122 | [106 permission-aware-retrieval-and-citations](../chapters/part-22/106-permission-aware-retrieval-and-citations/) |
| 123 | [107 reviewing-ai-edits](../chapters/part-22/107-reviewing-ai-edits/) |
| 124 | [108 apps-that-agents-can-use](../chapters/part-22/108-apps-that-agents-can-use/), then its [lab](../labs/README.md) |
| 125 | [109 delegated-authority-for-agents](../chapters/part-22/109-delegated-authority-for-agents/) |
| 126 | [110 background-agents-and-durable-runs](../chapters/part-22/110-background-agents-and-durable-runs/) |
| 127 | [111 the-model-gateway](../chapters/part-22/111-the-model-gateway/), then its [lab](../labs/README.md) |
| 128 | [112 models-in-the-browser](../chapters/part-22/112-models-in-the-browser/) |
| 129 | [113 releasing-prompt-and-model-changes](../chapters/part-22/113-releasing-prompt-and-model-changes/) |
| 130 | [Mock 28](../interviews/28-enterprise-ai-search.md), [mock 29](../interviews/29-ai-document-and-code-editor.md) or [mock 30](../interviews/30-agent-that-buys-and-books.md), then read [ADR 0010](../architecture-kit/worked-adrs/0010-delegated-authority-for-agents.md) |

## Week 19: Agents in the enterprise (Part 23)

| Day | Unit |
|-----|------|
| 131 | [114 agent-payments-and-mandates](../chapters/part-23/114-agent-payments-and-mandates/) |
| 132 | [115 recognizing-agent-traffic](../chapters/part-23/115-recognizing-agent-traffic/) |
| 133 | [116 agent-memory](../chapters/part-23/116-agent-memory/) |
| 134 | [117 running-generated-code-safely](../chapters/part-23/117-running-generated-code-safely/) |
| 135 | [118 ai-disclosure-and-content-provenance](../chapters/part-23/118-ai-disclosure-and-content-provenance/) |
| 136 | [119 codebases-agents-can-change](../chapters/part-23/119-codebases-agents-can-change/) |
| 137 | [Mock 31](../interviews/31-agent-checkout-for-a-retailer.md) or [mock 32](../interviews/32-ai-image-studio-for-a-brand-team.md), then read [ADR 0011](../architecture-kit/worked-adrs/0011-admitting-agent-traffic-and-payments.md) |

## Week 20: Regulated enterprise frontends (Part 24)

| Day | Unit |
|-----|------|
| 138 | [120 sso-scim-and-deprovisioning](../chapters/part-24/120-sso-scim-and-deprovisioning/) |
| 139 | [121 audit-logs-and-support-access](../chapters/part-24/121-audit-logs-and-support-access/) |
| 140 | [122 bulk-imports-and-operations](../chapters/part-24/122-bulk-imports-and-operations/) |
| 141 | [123 payment-pages-and-script-integrity](../chapters/part-24/123-payment-pages-and-script-integrity/) |
| 142 | [124 embeddable-widgets](../chapters/part-24/124-embeddable-widgets/) |
| 143 | [125 end-to-end-encryption-in-web-apps](../chapters/part-24/125-end-to-end-encryption-in-web-apps/) |
| 144 | [126 accessibility-compliance-at-scale](../chapters/part-24/126-accessibility-compliance-at-scale/) |
| 145 | [127 data-residency-in-the-frontend](../chapters/part-24/127-data-residency-in-the-frontend/) |
| 146 | [Mock 33](../interviews/33-hr-and-payroll-admin-console.md) or [mock 34](../interviews/34-embedded-checkout-platform.md), then read [ADR 0012](../architecture-kit/worked-adrs/0012-identity-lifecycle-for-enterprise-tenants.md) |

## Week 21: Frontend cybersecurity (Part 25)

| Day | Unit |
|-----|------|
| 147 | [128 xs-leaks-and-side-channels](../chapters/part-25/128-xs-leaks-and-side-channels/) |
| 148 | [129 dom-xss-gadgets-and-sanitizers](../chapters/part-25/129-dom-xss-gadgets-and-sanitizers/) |
| 149 | [130 clickjacking-and-ui-redressing](../chapters/part-25/130-clickjacking-and-ui-redressing/) |
| 150 | [131 session-theft-and-device-bound-sessions](../chapters/part-25/131-session-theft-and-device-bound-sessions/) |
| 151 | [132 hosting-untrusted-content](../chapters/part-25/132-hosting-untrusted-content/) |
| 152 | [133 account-takeover-and-abuse-defense](../chapters/part-25/133-account-takeover-and-abuse-defense/) |
| 153 | [134 package-publishing-and-build-provenance](../chapters/part-25/134-package-publishing-and-build-provenance/) |
| 154 | [135 browser-incident-response](../chapters/part-25/135-browser-incident-response/) |
| 155 | [Mock 35](../interviews/35-secure-document-collaboration-suite.md) or [mock 36](../interviews/36-online-banking-for-a-retail-bank.md), then read [ADR 0013](../architecture-kit/worked-adrs/0013-session-architecture-against-theft.md) |

## Week 22: Security architecture and trust (Part 26)

| Day | Unit |
|-----|------|
| 156 | [136 threat-modeling-a-frontend](../chapters/part-26/136-threat-modeling-a-frontend/) |
| 157 | [137 browser-extensions](../chapters/part-26/137-browser-extensions/) |
| 158 | [138 agentic-browsers-on-your-site](../chapters/part-26/138-agentic-browsers-on-your-site/) |
| 159 | [139 fedcm-and-federated-sign-in](../chapters/part-26/139-fedcm-and-federated-sign-in/) |
| 160 | [140 post-quantum-cryptography-for-web-apps](../chapters/part-26/140-post-quantum-cryptography-for-web-apps/) |
| 161 | [141 security-headers-as-code](../chapters/part-26/141-security-headers-as-code/) |
| 162 | [142 fraud-signals-without-fingerprinting](../chapters/part-26/142-fraud-signals-without-fingerprinting/) |
| 163 | [143 authorization-in-sync-engines](../chapters/part-26/143-authorization-in-sync-engines/) |
| 164 | [Mock 37](../interviews/37-secure-messaging-for-a-regulated-enterprise.md) or [mock 38](../interviews/38-ticketing-marketplace-on-sale-day.md), then read [ADR 0014](../architecture-kit/worked-adrs/0014-devices-hold-only-what-their-user-may-read.md) |

## Weeks 23-24: TypeScript (Part 27)

| Day | Unit |
|-----|------|
| 165 | [144 inference-and-generics](../chapters/part-27/144-inference-and-generics/) |
| 166 | [145 narrowing-and-discriminated-unions](../chapters/part-27/145-narrowing-and-discriminated-unions/) |
| 167 | [146 variance-and-assignability](../chapters/part-27/146-variance-and-assignability/) |
| 168 | [147 types-at-the-runtime-boundary](../chapters/part-27/147-types-at-the-runtime-boundary/) |
| 169 | [148 conditional-and-mapped-types](../chapters/part-27/148-conditional-and-mapped-types/) |
| 170 | [149 type-check-performance](../chapters/part-27/149-type-check-performance/) |
| 171 | [150 migrating-to-typescript-6-and-7](../chapters/part-27/150-migrating-to-typescript-6-and-7/) |
| 172 | [151 types-for-published-packages](../chapters/part-27/151-types-for-published-packages/) |

## Week 25: JavaScript you are asked to build (Part 28)

| Day | Unit |
|-----|------|
| 173 | [152 promise-combinators](../chapters/part-28/152-promise-combinators/) |
| 174 | [153 concurrency-limits-and-retries](../chapters/part-28/153-concurrency-limits-and-retries/) |
| 175 | [154 event-emitters](../chapters/part-28/154-event-emitters/) |
| 176 | [155 lru-cache-and-memoize](../chapters/part-28/155-lru-cache-and-memoize/) |
| 177 | [156 deep-clone](../chapters/part-28/156-deep-clone/) |
| 178 | [157 deep-equality](../chapters/part-28/157-deep-equality/) |

## Short tracks

- **Interview in 2 weeks:** 01, 07, 08, 11, 12, 13, 09, 10, 18, 22 + mocks 01-02
- **Perf:** 03-05, 17-20, 27
- **A11y + security:** 14, 21-24
- **Architecture:** 25-28, 17, 07, 09
- **Client state:** 42-48, then 09, 10, 33
- **Delivery and reliability:** 49-56, then 20, 26, 28
- **Collaboration and media:** 57-63, then 15, 28, 33, 38
- **Platform architecture:** 64-71, then 17, 37, 40, 54
- **Security, identity and privacy:** 72-77, then 22, 23, 24, 36
- **Advanced rendering and delivery:** 78-83, then 03, 06, 17, 20, 26
- **Architecture leadership:** 84-86, then the [architecture kit](../architecture-kit/), 65, 66, 67
- **Agentic AI and AG-UI:** 87-95, then 02, 05, 22, 28, 36, 44, and mocks 23-24
- **Enterprise applications:** 96-104, then 33, 42, 46, 49, 71, and mocks 25-27
- **AI product engineering:** 105-113, then 87, 89, 92, 96, 50, 51, and mocks 28-30
- **Agents in the enterprise:** 114-119, then 108, 109, 110, 36, 24, 54, and mocks 31-32
- **Regulated enterprise:** 120-127, then 23, 24, 36, 52, 74, 96, 97, and mocks 33-34
- **Frontend security:** 128-135, then 23, 24, 36, 72, 73, 74, 75, 77, and mocks 35-36
- **Security architecture:** 136-143, then 96, 99, 120, 125, 131, 133, and mocks 37-38
- **TypeScript:** 144-151, then 43, 44, 47, 68
- **Coding rounds:** 152-157, then 01, 02, 46, 155

See also [COMPANY_MAPPING.md](COMPANY_MAPPING.md) and [GLOSSARY.md](GLOSSARY.md).
