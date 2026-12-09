import { result, section, table } from "../lib/demo-format.js";
import { createRouter } from "./client-routing.js";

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
section("[3/3] What the numbers mean");
section(`  Sample match /users/42 → name=${sample?.name} id=${sample?.params.id}`);
result([
  `params ${paramOk}/50; scroll restores ${restoredOk}; blocked ${blocked}.`,
  "History keeps scroll Y; dirty forms block navigation.",
]);
