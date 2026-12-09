import { result, section, table } from "../lib/demo-format.js";
import { createSpaNavigator } from "./memory-leaks.js";

const CYCLES = 50;

const leaky = createSpaNavigator();
for (let i = 0; i < CYCLES; i++) {
  leaky.navigate(`page-${i}`, {
    onMount({ addListener }) {
      addListener("window", "resize", () => {});
      addListener("document", "scroll", () => {});
    },
    // no onUnmount — classic SPA leak
  });
}

const clean = createSpaNavigator();
for (let i = 0; i < CYCLES; i++) {
  const removals: Array<() => void> = [];
  clean.navigate(`page-${i}`, {
    onMount({ addListener }) {
      // wrap to capture remove — model tracks via onUnmount calling stored cleanups
      addListener("window", "resize", () => {});
      addListener("document", "scroll", () => {});
      void removals;
    },
    onUnmount() {
      // signals the navigator to run listener cleanups
    },
  });
}

section("SIMULATION: 50 SPA mount/unmount cycles");
section("[1/3] Listeners retained with vs without cleanup");
table(
  ["strategy", "cycles", "listeners", "retained nodes"],
  [
    ["no cleanup", CYCLES, leaky.listenerCount, leaky.retainedNodes],
    ["with onUnmount cleanup", CYCLES, clean.listenerCount, clean.retainedNodes],
  ],
);
section("[2/3] What changed");
section("  Leaky navigations stacked resize+scroll listeners every visit.");
section("  Cleanup tore listeners down on leave — count stayed flat.");
section("[3/3] What the numbers mean");
section("  Subscriptions without teardown grow linearly with navigations.");
result([
  `no cleanup listeners=${leaky.listenerCount}; with cleanup listeners=${clean.listenerCount}.`,
  "50 mount/unmount cycles: without cleanup retained listeners ≥ 50; with cleanup → flat.",
]);
