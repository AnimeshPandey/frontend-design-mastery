# Architecture kit

Templates, checklists and worked examples for front-end architecture decisions, written to be copied into a team's own repository. Each one points at the chapters whose demos give the numbers to reason with.

## Templates and checklists

| File | Use it when | Chapters to read first |
|------|-------------|------------------------|
| [ADR template](adr-template.md) | Recording one decision that is hard to reverse: a framework, a state layer, a rendering strategy | 26, 42, 46, 65, 84 |
| [RFC template](rfc-template.md) | Proposing a change that several teams must agree on before work starts | 66, 67, 68 |
| [Migration plan template](migration-plan-template.md) | Moving routes, packages or users from an old system to a new one without a freeze | 49, 50, 67 |
| [Review checklist](review-checklist.md) | Reviewing an RFC or a large change: 25 questions on performance, accessibility, security, reliability and ownership | 20, 21, 56, 66, 74 |
| [Capacity and cost worksheet](cost-worksheet.md) | Costing traffic, delivery, CI and observability, and working out payback | 52, 81, 83, 85 |
| [Fitness-function catalogue](fitness-functions.md) | Choosing the CI checks and alerts that show a decision still holds | 55, 56, 64, 66 |
| [Postmortem template](postmortem-template.md) | Writing up an incident without blame, with actions that each have a check | 49, 50, 52, 56 |

## Worked ADRs

Filled-in ADRs for common front-end decisions. Each one quotes the chapter demos for its numbers. Read them for the shape of the argument, then replace the numbers with your own measurements.

| ADR | Decision | Chapters it cites |
|-----|----------|-------------------|
| [0001 Rendering strategy](worked-adrs/0001-rendering-strategy.md) | Static pages with islands for product and category pages | 20, 26, 42, 55, 67, 79, 84 |
| [0002 State and data layer](worked-adrs/0002-state-and-data-layer.md) | Server state in a query cache, client state where it is used | 9, 33, 42, 43, 46, 47, 52 |
| [0003 Microfrontends or not](worked-adrs/0003-microfrontends-or-not.md) | A modular monolith with stream-aligned teams, not runtime microfrontends | 36, 37, 49, 50, 65, 66, 86 |
| [0004 Build and monorepo](worked-adrs/0004-build-and-monorepo.md) | One monorepo with affected-only builds and a remote cache | 55, 64, 65, 66, 85 |
| [0005 Auth and session](worked-adrs/0005-auth-and-session.md) | Backend-for-frontend sessions in httpOnly cookies, passkeys first | 23, 24, 56, 72, 73, 75, 76 |
| [0006 Design-token strategy](worked-adrs/0006-design-token-strategy.md) | Tokens as CSS custom properties in cascade layers | 24, 40, 41, 68, 70 |
| [0007 Agent UI protocol](worked-adrs/0007-agent-ui-protocol.md) | AG-UI as the event protocol between agents and the app, not a bespoke stream per team | 87, 88, 89, 91, 92, 93, 94 |
| [0008 Sync engine for the issue tracker](worked-adrs/0008-sync-engine-for-the-issue-tracker.md) | A local database with named operations, rebasing and one leader tab, instead of a query cache | 46, 57, 96, 97, 98, 99, 100, 104 |
| [0009 Relationship-based permissions](worked-adrs/0009-relationship-based-permissions.md) | A permission service with batch checks, consistency tokens and pushed revocations, instead of role checks in the client | 96, 97 |
| [0010 Delegated authority for agents](worked-adrs/0010-delegated-authority-for-agents.md) | Exchanged, down-scoped tokens bound to the agent and approvals for consequential actions, never the user's own token | 108, 109, 110 |
| [0011 Admitting agent traffic and payments](worked-adrs/0011-admitting-agent-traffic-and-payments.md) | Agents verified by signature and limited per operator and end user, paying through a checkout API with single-use mandates | 114, 115, 109 |
| [0012 Identity lifecycle for enterprise tenants](worked-adrs/0012-identity-lifecycle-for-enterprise-tenants.md) | SCIM provisioning where deactivation revokes sessions, tokens and grants and clears open tabs, with service accounts and a weekly reconcile | 120, 121, 96 |
| [0013 Session architecture against theft](worked-adrs/0013-session-architecture-against-theft.md) | A backend for frontend with device-bound sessions where supported, passkey step-up instead of sign-outs, and build ids for scoped revocation | 131, 133, 135 |
| [0014 Devices hold only what their user may read](worked-adrs/0014-devices-hold-only-what-their-user-may-read.md) | Server-side read rules with removals that purge every local copy, deletion on a refused sync, a 7-day key lease on the encrypted local store, and writes re-checked on the server | 143, 120, 99 |

## How to use them

- Keep each record short enough to read in five minutes; link to the RFC or the data for the long version.
- Put numbers in: bundle sizes, latency at a percentile, CI minutes, error rates. A decision with no numbers cannot be revisited when they change.
- Store ADRs next to the code they govern (`docs/adr/0007-….md`), numbered and never edited after acceptance; a later ADR supersedes an earlier one.
- Name the fitness function that would tell you the decision has stopped holding, and run it in CI where you can (chapters 55, 66).
- Review one-way decisions with more people and more evidence than two-way ones (chapter 84).
