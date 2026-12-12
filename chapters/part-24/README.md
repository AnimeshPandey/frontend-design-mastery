# Part 24: Regulated enterprise frontends

Chapters 120 to 127. Each folder has the chapter README, the model, a deterministic `demo.ts`, its tests and `challenges.test.ts`. The full list of parts is in the [main README](../../README.md).

| # | Chapter | What the demo proves |
|---|---------|----------------------|
| 120 | [120 · SSO, SCIM and Deprovisioning](120-sso-scim-and-deprovisioning/) | with SSO alone a leaver keeps access a median 609 minutes; SCIM deactivation still leaves 948 per 1,000 active after an hour; revoking sessions and pushing a session-revoked event takes that and open tabs showing data to 0. |
| 121 | [121 · Audit Logs and Support Access](121-audit-logs-and-support-access/) | browser-sent audit events miss 758 reads and accept 50 forged ones; a shared admin login puts 22,763 actions under the wrong name; an hourly signed digest leaves 1 tampering insider in 1,000 undetected. |
| 122 | [122 · Bulk Imports and Operations](122-bulk-imports-and-operations/) | row-by-row imports create 2,492 duplicate rows, keyed batches none; select all that sends the page misses 11,909 of 12,000 rows; undo from a change log that skips edited rows loses 0 edits instead of 7,755. |
| 123 | [123 · Payment Pages and Script Integrity](123-payment-pages-and-script-integrity/) | skimming code runs 1,954 days per 1,000 pages with nothing checked, 860 with CSP and 0 with hosted card fields; data-centre scans never notice 598 of 1,000 incidents, browser reports 95. |
| 124 | [124 · Embeddable Widgets](124-embeddable-widgets/) | injected markup looks wrong on 532 of 1,000 hosts and breaks 153; a normal cookie leaves 37.8% of visits signed out; latest-only releases break each host 366.3 days, a host-named API version none. |
| 125 | [125 · End-to-End Encryption in Web Apps](125-end-to-end-encryption-in-web-apps/) | no key backup loses 1,241 of 10,000 people's data, a passkey-wrapped backup 147 with no breach exposure; a ratchet tree needs 13 encryptions per removal instead of 4,999. |
| 126 | [126 · Accessibility Compliance at Scale](126-accessibility-compliance-at-scale/) | a yearly audit leaves issues live 228.2 days, CI rules plus shared components plus manual passes 2.8; a conformance report regenerated with a manual checklist carries 14 days of false claims a year instead of 3,175. |
| 127 | [127 · Data Residency in the Frontend](127-data-residency-in-the-frontend/) | default tool regions send 2,450.8 personal events per 1,000 views out of the EU, an EU collector with tokens 8.5; nearest-edge TLS decrypts 12,056 responses a day abroad, regional processing none. |
