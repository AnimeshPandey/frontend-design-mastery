import { result, section, table } from "../lib/demo-format.js";
import { createBundleGraph } from "./code-splitting.js";

const SPEED = 10; // bytes / ms

const graph = createBundleGraph({
  entry: "home",
  modules: {
    app: { id: "app", bytes: 40 },
    home: { id: "home", bytes: 20 },
    settings: { id: "settings", bytes: 80 },
    admin: { id: "admin", bytes: 120 },
  },
  routes: {
    home: ["app", "home"],
    settings: ["app", "settings"],
    admin: ["app", "admin"],
  },
  lazy: ["settings", "admin"],
});

const initial = graph.initialBytes();
const initialIds = graph.initialModuleIds();

const cold = createBundleGraph({
  entry: "home",
  modules: {
    app: { id: "app", bytes: 40 },
    home: { id: "home", bytes: 20 },
    settings: { id: "settings", bytes: 80 },
  },
  routes: {
    home: ["app", "home"],
    settings: ["app", "settings"],
  },
  lazy: ["settings"],
});
const noPreload = cold.navigate("settings", {
  nowMs: 0,
  networkBytesPerMs: SPEED,
});

const warm = createBundleGraph({
  entry: "home",
  modules: {
    app: { id: "app", bytes: 40 },
    home: { id: "home", bytes: 20 },
    settings: { id: "settings", bytes: 80 },
  },
  routes: {
    home: ["app", "home"],
    settings: ["app", "settings"],
  },
  lazy: ["settings"],
});
warm.preload("settings", 0);
const withPreload = warm.navigate("settings", {
  nowMs: 50, // 50ms * 10 B/ms = 500 bytes prefetched (>80)
  networkBytesPerMs: SPEED,
});

section("SIMULATION: SPA bundles — entry vs lazy settings route");
section("[1/3] Initial download excludes lazy route bytes");
table(
  ["set", "bytes", "modules"],
  [
    ["initial (home)", initial, initialIds.join(",")],
    ["lazy modules", 80 + 120, "settings,admin"],
  ],
);
section("[2/3] Navigate to settings: cold vs preloaded");
table(
  ["strategy", "wait ms", "downloaded bytes"],
  [
    ["no preload", noPreload.waitMs, noPreload.downloadedBytes],
    ["preload 50 ms earlier", withPreload.waitMs, withPreload.downloadedBytes],
  ],
);
section("[3/3] What the numbers mean");
section("  Preload overlaps chunk download with idle time; wait ≈ remaining bytes / bandwidth.");
result([
  `initial ${initial} B (no lazy); cold wait ${noPreload.waitMs} ms; preload wait ${withPreload.waitMs} ms.`,
  "Lazy routes stay out of the entry set; preload shrinks navigation wait.",
]);
