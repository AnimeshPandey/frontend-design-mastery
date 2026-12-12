import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { CREDENTIALS, OFFBOARD, SYNC, accounts, changes, credentials, drift, leavers, offboard } from "./sso-scim-and-deprovisioning.js";

section("MODEL: a B2B app sold to enterprises that sign in with their own identity provider");

section("[1/3] 1,000 people leave; the IdP disables them 0-40 min after HR does; 40% have a remember-me token; half leave a tab open");
const ls = leavers(mulberry32(120), 1_000);
const ob = OFFBOARD.map((p) => ({ how: p.how, ...offboard(ls, p) }));
table(
  ["what ends a leaver's access", "median minutes of access", "could still act after 1 hour, per 1,000", "after 1 day", "tabs still showing data after 1 hour"],
  ob.map((r) => [r.how, r.median.toFixed(0), r.afterHour.toFixed(0), r.afterDay.toFixed(0), r.tabs.toFixed(0)]),
);

section("[2/3] the same leavers, 30 days later: 15% kept a password from before SSO, 20% made API tokens, 10% granted OAuth apps");
const as = accounts(mulberry32(1201), 1_000);
const cr = CREDENTIALS.map((p) => ({ how: p.how, ...credentials(as, p) }));
table(
  ["what deprovisioning removes", "leavers with a credential that still works, per 1,000", "team integrations broken"],
  cr.map((r) => [r.how, r.working.toFixed(0), r.broken.toFixed(0)]),
);

section("[3/3] 10,000 team moves and departures over 90 days; 5% of movers had a grant added by hand in the app");
const cs = changes(mulberry32(1202), 10_000);
const dr = SYNC.map((p) => ({ how: p.how, ...drift(cs, p) }));
table(
  ["how the app learns about changes", "days a mover keeps the old team's access", "leavers' accounts still active on day 90", "hand-added grants still in place"],
  dr.map((r) => [r.how, r.staleDays.toFixed(2), String(r.orphans), String(r.handLeft)]),
);

result([
  `with SSO alone a leaver kept access for a median ${ob[0]!.median.toFixed(0)} minutes and ${ob[0]!.afterDay.toFixed(0)} per 1,000 still had it after a day; SCIM deactivation alone still left ${ob[1]!.afterHour.toFixed(0)} active after an hour, because live sessions kept working; revoking sessions on deactivation cut that to ${ob[2]!.afterHour.toFixed(0)}, and a session-revoked event to ${ob[3]!.afterHour.toFixed(0)}, with ${ob[3]!.tabs.toFixed(0)} tabs still showing data against ${ob[2]!.tabs.toFixed(0)}`,
  `30 days later ${cr[0]!.working.toFixed(0)} leavers per 1,000 had a password, token or OAuth grant that still worked with SSO alone and ${cr[1]!.working.toFixed(0)} after SCIM deactivation; revoking tokens took that to 0 but broke ${cr[2]!.broken.toFixed(0)} team integrations, and service accounts brought that to ${cr[3]!.broken.toFixed(0)}`,
  `just-in-time provisioning left movers with their old team's access for ${dr[0]!.staleDays.toFixed(2)} days and ${dr[0]!.orphans} leavers' accounts active; SCIM every 40 minutes cut the first to ${dr[2]!.staleDays.toFixed(2)}, nearly all from ${dr[2]!.handLeft} hand-added grants, and a weekly reconcile to ${dr[3]!.staleDays.toFixed(2)}`,
]);
