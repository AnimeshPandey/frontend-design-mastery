import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { CHECKS, REMOTE, SERVING, check, malicious, remote, serving, uploads, views } from "./hosting-untrusted-content.js";

section("MODEL: a project tool where people attach files to tasks and paste images into comments");

section("[1/3] 10,000 malicious uploads a month and 20,000 legitimate HTML files people want to preview");
const ms = malicious(mulberry32(132), 10_000);
const se = SERVING.map((s) => ({ how: s.how, ...serving(ms, s, 20_000) }));
table(
  ["where and how uploads are served", "ran as the app", "same-site requests forged", "other people's files read", "HTML previews broken"],
  se.map((r) => [r.how, String(r.app), String(r.sameSite), String(r.files), String(r.brokenPreviews)]),
);

section("[2/3] 100,000 uploads a day: what checking them on the way in catches");
const us = uploads(mulberry32(1321), 100_000);
const ch = CHECKS.map((c) => ({ how: c.how, ...check(us, c) }));
table(
  ["upload check", "disguised or polyglot files accepted", "photos served with a GPS location", "legitimate uploads rejected", "photos shown sideways"],
  ch.map((r) => [r.how, String(r.accepted), String(r.gps), String(r.rejected), String(r.sideways)]),
);

section("[3/3] 100,000 views a day of comments with images from other sites");
const vs = views(mulberry32(1322), 100_000);
const re = REMOTE.map((r) => ({ how: r.how, ...remote(vs, r) }));
table(
  ["remote images", "viewer IP addresses sent to image hosts", "opens a tracking image reported", "images stale or hidden"],
  re.map((r) => [r.how, String(r.ips), String(r.opens), String(r.stale)]),
);

result([
  `serving uploads from the app origin with their own Content-Type ran ${se[0]!.app} as the app; extension types and nosniff left ${se[1]!.app}, mostly SVGs; CSP sandbox left ${se[2]!.app} on routes that missed the header, and both broke ${se[1]!.brokenPreviews} previews; a subdomain allowed ${se[3]!.sameSite} same-site forgeries and ${se[3]!.files} file reads; a shared separate origin still allowed ${se[4]!.files}; one origin per file allowed ${se[5]!.app + se[5]!.sameSite + se[5]!.files}`,
  `trusting extensions accepted ${ch[0]!.accepted} disguised files and served ${ch[0]!.gps} photos with a location; signature checks accepted ${ch[1]!.accepted} polyglots and rejected ${ch[1]!.rejected} HEIC photos; re-encoding accepted ${ch[2]!.accepted} and stripped every location but turned ${ch[2]!.sideways} photos sideways until the orientation was applied first`,
  `loading remote images directly sent ${re[0]!.ips} viewer IP addresses to image hosts; a proxy sent none but still reported ${re[1]!.opens} opens; storing images at post time reported none and left ${re[2]!.stale} changing images stale; click to load reported ${re[3]!.opens} and hid ${re[3]!.stale}`,
]);
