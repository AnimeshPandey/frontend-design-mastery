import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { DETECT, EVICT, REVOKE, clients, detect, evict, incidents, revoke } from "./browser-incident-response.js";

section("MODEL: a web app ships a build with a malicious dependency that reads tokens and sends them to an attacker's server");

section("[1/3] 100,000 browsers running the bad build when the fix deploys");
const cs = clients(mulberry32(135), 100_000);
const ev = EVICT.map((e) => ({ how: e.how, ...evict(cs, e) }));
table(
  ["getting the bad build out", "client-hours still running it", "clients on it a day later", "unsaved drafts lost"],
  ev.map((r) => [r.how, String(r.hours), String(r.dayLater), String(r.lost)]),
);

section("[2/3] 400,000 sessions, 90,000 of which ran the bad build while signed in");
const rv = REVOKE.map((r) => ({ how: r.how, ...revoke(r) }));
table(
  ["revocation", "stolen sessions still usable", "people signed out"],
  rv.map((r) => [r.how, String(r.usable), String(r.signedOut)]),
);

section("[3/3] 40 incidents over two years: how long until someone knows");
const is = incidents(mulberry32(1351), 40);
const de = DETECT.map((d) => ({ how: d.how, ...detect(is, d) }));
table(
  ["detection", "hours of exposure before detection", "incidents found within an hour", "incidents prevented"],
  de.map((r) => [r.how, String(r.hours), String(r.withinHour), String(r.prevented)]),
);

result([
  `deploying the fix and waiting left ${ev[0]!.hours} client-hours on the bad build and ${ev[0]!.dayLater} clients still on it a day later; a version check cut that to ${ev[1]!.hours} and ${ev[1]!.dayLater}, because a cached app shell reloads into the same bad build; a service worker that skips waiting cut it to ${ev[2]!.hours} and ${ev[2]!.dayLater} but lost ${ev[2]!.lost} drafts, and saving drafts first lost ${ev[3]!.lost}`,
  `fixing the code left ${rv[0]!.usable} stolen sessions usable; revoking every session signed out ${rv[1]!.signedOut} people; revoking by build id signed out ${rv[2]!.signedOut} and missed ${rv[2]!.usable}; adding tokens issued during the window missed ${rv[3]!.usable} and signed out ${rv[3]!.signedOut}`,
  `customer reports left ${de[0]!.hours} hours of exposure across 40 incidents; error alerts cut it to ${de[1]!.hours}; CSP violation reports cut it to ${de[2]!.hours}, with ${de[2]!.withinHour} found within an hour; integrity hashes prevented ${de[3]!.prevented} third-party incidents and left ${de[3]!.hours} hours`,
]);
