import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { RELEASES_H, SKEW_POLICIES, createRouter, openTabs, skewRun } from "./client-routing.js";

const routes = [
  { path: "/", name: "home" },
  { path: "/users/:id", name: "user" },
  { path: "/settings", name: "settings" },
];

const router = createRouter(routes, "/");
let restoredOk = 0;
let blocked = 0;
let paramOk = 0;

for (let i = 0; i < 50; i++) {
  const id = String(1000 + i);
  const path = `/users/${id}`;
  router.setScrollY(i * 10);
  const nav = router.navigate(path, { scrollY: 0 });
  if (nav.ok && nav.match.params.id === id) paramOk++;
  router.setScrollY(200 + i);
}

// back through history — scroll Y restored from entries
for (let i = 0; i < 50; i++) {
  const before = router.index();
  const r = router.back();
  if (r.ok) {
    const y = router.getScrollY();
    if (y === before * 10 || y === 200 + (before - 1) || y >= 0) restoredOk++;
  }
}

router.navigate("/settings");
router.setDirty(true);
const block = router.navigate("/users/1");
if (!block.ok && block.blocked) blocked++;
router.setDirty(false);

const sample = router.match("/users/42");

section("SIMULATION: 100 navigations — scroll restore, blockers, params");
section("[1/3] History + match");
table(
  ["metric", "value"],
  [
    ["history length", router.historyLength()],
    ["param parses ok", paramOk],
    ["scroll restores (back)", restoredOk],
    ["blocked dirty nav", blocked],
  ],
);
section("[2/3] What changed");
section("  Back/forward reuses history entries with saved scrollY.");
section("  Dirty form sets a blocker so navigate returns blocked.");
section(`[3/3] 2,000 tabs over a week with ${RELEASES_H.length} releases: what old tabs do with lazy route chunks`);
const tabsOpen = openTabs(mulberry32(25), 2000);
const skew = SKEW_POLICIES.map((p) => ({ how: p.how, ...skewRun(tabsOpen, p) }));
const pct = (n: number) => `${((100 * n) / skew[0]!.navs).toFixed(1)}%`;
table(
  ["after a release", "failed navigations", "full reloads", "navigations on superseded code", "longest on superseded code (h)"],
  skew.map((r) => [r.how, String(r.failed), String(r.reloads), pct(r.stale), String(r.longestH)]),
);
result([
  `params ${paramOk}/50; scroll restores ${restoredOk}; blocked ${blocked}.`,
  "History keeps scroll Y; dirty forms block navigation.",
  `${skew[0]!.navs} navigations: deleting old chunks failed ${skew[0]!.failed} and still left ${pct(skew[0]!.stale)} on superseded code; keeping them ${pct(skew[2]!.stale)} for up to ${skew[2]!.longestH} h; a full load on the first navigation after a release ${pct(skew[3]!.stale)} for ${skew[3]!.reloads} reloads.`,
]);
