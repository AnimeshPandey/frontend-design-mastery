import { result, section, table } from "../../../lib/demo-format.js";
import { ENGINES, ENGINE_PLANS, FIXES, FLOWS, PAGE, acrossEngines, brokenFlows, filterTime, fixed, isolated, load, type Coep, type Coop, type Flow } from "./cross-origin-isolation.js";

const redirectFlows: Flow[] = FLOWS.map((f) => ({ ...f, usesOpener: false }));
const configs: { name: string; coop: Coop; coep: Coep; page: typeof PAGE; flows: Flow[] }[] = [
  { name: "no headers", coop: "unsafe-none", coep: "unsafe-none", page: PAGE, flows: FLOWS },
  { name: "COEP require-corp only", coop: "unsafe-none", coep: "require-corp", page: PAGE, flows: FLOWS },
  { name: "COOP same-origin-allow-popups + COEP require-corp", coop: "same-origin-allow-popups", coep: "require-corp", page: PAGE, flows: FLOWS },
  { name: "COOP same-origin + COEP require-corp", coop: "same-origin", coep: "require-corp", page: PAGE, flows: FLOWS },
  { name: "COOP same-origin + COEP credentialless", coop: "same-origin", coep: "credentialless", page: PAGE, flows: FLOWS },
  { name: "COOP same-origin + COEP require-corp, after fixes", coop: "same-origin", coep: "require-corp", page: fixed(PAGE), flows: redirectFlows },
];

section(`MODEL: a product page with ${PAGE.length} subresources and embeds, ${FLOWS.length} popup flows, and a wasm image filter that can use 8 threads`);
section("[1/3] What each header configuration gives and breaks");
const rows = configs.map((c) => {
  const iso = isolated(c.coop, c.coep);
  const statuses = c.page.map((r) => load(r, c.coep));
  return { ...c, iso, blocked: statuses.filter((s) => s === "blocked").length, broken: brokenFlows(c.coop, c.flows), ms: filterTime(iso) };
});
table(
  ["headers", "crossOriginIsolated", "SharedArrayBuffer", `embeds blocked (of ${PAGE.length})`, `popup flows broken (of ${FLOWS.length})`, "image filter"],
  rows.map((r) => [r.name, r.iso ? "true" : "false", r.iso ? "available" : "missing", r.blocked, r.broken, `${r.ms} ms`]),
);

section("[2/3] Embed report under COEP require-corp, with the change that unblocks each one");
table(
  ["resource", "kind", "site", "status", "fix"],
  PAGE.map((r) => [r.name, r.kind, r.site, load(r, "require-corp"), load(r, "require-corp") === "ok" ? "-" : FIXES[r.name]!.fix]),
);

section("[3/3] The same plans in three browser engines, with COOP same-origin and popups as redirects: image filter time and embeds blocked");
const engineRows = ENGINE_PLANS.map((p) => ({ how: p.how, ...acrossEngines(PAGE, p) }));
table(
  ["COEP and fixes", ...ENGINES.map((e) => e.name), `engines isolated with nothing blocked (of ${ENGINES.length})`],
  engineRows.map((r) => [r.how, ...r.engines.map((x) => `${x.ms} ms, ${x.blocked} blocked`), r.ready]),
);

const strict = rows[3]!;
const cred = rows[4]!;
const done = rows[5]!;
result([
  `COOP same-origin + COEP require-corp makes the page cross-origin isolated but blocks ${strict.blocked} of ${PAGE.length} embeds and breaks ${strict.broken} of ${FLOWS.length} popup flows; credentialless blocks ${cred.blocked}; after the fixes and redirect flows, ${done.blocked} and ${done.broken}.`,
  `SharedArrayBuffer exists only when isolated: the image filter takes ${rows[0]!.ms} ms on one thread and ${done.ms} ms on 8; COEP alone, or COOP same-origin-allow-popups, leaves the page not isolated.`,
  `in three engines the fixes above leave ${engineRows[2]!.engines.map((x) => `${x.engine} ${x.blocked}`).join(", ")} blocked, since only Chromium has the credentialless iframe attribute; credentialless leaves Safari not isolated at ${engineRows[1]!.engines[2]!.ms} ms; with the video vendor sending COEP and CORP, ${engineRows[4]!.ready} of ${ENGINES.length} engines are isolated with nothing blocked.`,
]);
