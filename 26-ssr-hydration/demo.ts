import { result, section, table } from "../lib/demo-format.js";
import { mulberry32 } from "../lib/rng.js";
import {
  createHydrationModel,
  renderStable,
  renderWithNow,
} from "./ssr-hydration.js";

const model = createHydrationModel();
const rng = mulberry32();

// Server rendered at t=1000
const serverNow = renderWithNow("ts", () => 1000);
// Client render uses Date.now()-like drifting clock
let t = 1000;
const bad = model.hydrate(serverNow, () => renderWithNow("ts", () => ++t), {});

model.reset();
const serverStable = renderStable("ts", 1000);
const good = model.hydrate(serverStable, () => renderStable("ts", 1000), {});

let randomMismatches = 0;
const m2 = createHydrationModel();
for (let i = 0; i < 10; i++) {
  const s = renderWithNow("r", () => 1);
  const r = m2.hydrate(s, () => renderWithNow("r", () => Math.floor(rng.next() * 1e9)), {});
  randomMismatches += r.mismatches;
}

section("SIMULATION: SSR HTML vs client render — Date.now / random mismatches");
section("[1/3] Mismatch counters");
table(
  ["case", "mismatches"],
  [
    ["Date.now in render", bad.mismatches],
    ["fixed seed / stable", good.mismatches],
    ["Math.random ×10 renders", randomMismatches],
  ],
);
section("[2/3] What changed");
section("  Non-deterministic render inputs diverge server HTML from client.");
section("  Identical inputs checksum-match → 0 mismatches.");
section("[3/3] What the numbers mean");
section("  Guard browser-only values or suppressHydrationWarning for known hosts.");
result([
  `Date.now → ${bad.mismatches} mismatch(es); stable → ${good.mismatches}; random×10 → ${randomMismatches}.`,
  "Identical render inputs ⇒ 0 hydration mismatches.",
]);
