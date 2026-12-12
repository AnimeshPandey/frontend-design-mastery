import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { COMPOSITIONS, composeRun, createFederationModel, links } from "./module-federation-tradeoffs.js";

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
section("[3/3] A page with two remotes, 10,000 loads on mixed networks: how the remotes arrive");
const nets = links(mulberry32(37), 10_000);
const comps = COMPOSITIONS.map((c) => ({ how: c.how, ...composeRun(nets, c) }));
table(
  ["composition", "requests", "KB", "load p75 ms"],
  comps.map((r) => [r.how, String(r.requests), String(r.kb), String(r.p75)]),
);
result([
  `shared ${shared.totalBytes}B vs isolated ${isolated.totalBytes}B; remote fail hostUp=${fail.hostUp}.`,
  "Federation trades deploy independence for shared-dep coupling.",
  `load p75: one build ${comps[0]!.p75} ms; runtime remotes ${comps[1]!.p75} ms; preloaded ${comps[2]!.p75} ms; a second React ${comps[3]!.p75} ms and ${comps[3]!.kb} KB.`,
]);
