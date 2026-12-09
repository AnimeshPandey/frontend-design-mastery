import { result, section, table } from "../lib/demo-format.js";
import { createFederationModel } from "./module-federation-tradeoffs.js";

const fed = createFederationModel();
fed.registerHost([
  { name: "react", bytes: 100_000, version: "18.2.0" },
  { name: "scheduler", bytes: 20_000, version: "0.23.0" },
]);
fed.registerRemote("checkout", [
  { name: "react", bytes: 100_000, version: "18.2.0" },
  { name: "lodash", bytes: 70_000, version: "4.17.21" },
]);
fed.registerRemote("admin", [
  { name: "react", bytes: 100_000, version: "18.3.0" },
]);

const shared = fed.bundleBytes("shared");
const isolated = fed.bundleBytes("isolated");

fed.setRemoteStatus("checkout", "down");
const fail = fed.loadRemote("checkout");
const host = fed.loadRemote("admin");

section("SIMULATION: host+remote — shared singleton vs duplicate bytes");
section("[1/3] Bundle cost");
table(
  ["mode", "totalBytes", "shared", "duplicated"],
  [
    ["shared", shared.totalBytes, shared.shared.join(",") || "-", shared.duplicated.join(",") || "-"],
    ["isolated", isolated.totalBytes, "-", isolated.duplicated.join(",") || "-"],
  ],
);
section("[2/3] Failure isolation");
table(
  ["remote", "hostUp", "loaded", "error"],
  [
    ["checkout(down)", String(fail.hostUp), String(fail.remoteLoaded), fail.error ?? "-"],
    ["admin(up)", String(host.hostUp), String(host.remoteLoaded), host.error ?? "-"],
  ],
);
section("[3/3] What the numbers mean");
section("  Sharing matching versions saves bytes; isolation duplicates; host stays up.");
result([
  `shared ${shared.totalBytes}B vs isolated ${isolated.totalBytes}B; remote fail hostUp=${fail.hostUp}.`,
  "Federation trades deploy independence for shared-dep coupling.",
]);
