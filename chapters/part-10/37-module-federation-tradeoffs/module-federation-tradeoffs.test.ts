import { describe, expect, it } from "vitest";
import { COMPOSITIONS, composeLoad, createFederationModel } from "./module-federation-tradeoffs.js";
import { mulberry32 } from "../../../lib/rng.js";

describe("federation model", () => {
  it("shared mode saves bytes vs isolated", () => {
    const f = createFederationModel();
    f.registerHost([{ name: "react", bytes: 100, version: "1" }]);
    f.registerRemote("r", [{ name: "react", bytes: 100, version: "1" }]);
    expect(f.bundleBytes("shared").totalBytes).toBeLessThan(
      f.bundleBytes("isolated").totalBytes,
    );
  });

  it("keeps host up when remote fails", () => {
    const f = createFederationModel();
    f.registerHost([]);
    f.registerRemote("x", [], "down");
    const r = f.loadRemote("x");
    expect(r.hostUp).toBe(true);
    expect(r.remoteLoaded).toBe(false);
  });
});

describe("property: sharing never costs more than isolation", () => {
  it("shared bytes are at most isolated bytes, matching versions are never duplicated, and the host survives any remote", () => {
    const names = ["react", "react-dom", "lodash", "date-fns", "zod"];
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const pkg = (name: string) => ({ name, bytes: rng.int(1_000, 100_000), version: rng.next() < 0.7 ? "1.0.0" : "2.0.0" });
      const f = createFederationModel();
      f.registerHost(names.filter(() => rng.next() < 0.6).map(pkg));
      const remotes = rng.int(1, 4);
      for (let r = 0; r < remotes; r++) f.registerRemote(`r${r}`, names.filter(() => rng.next() < 0.5).map(pkg), rng.next() < 0.3 ? "down" : "up");
      const shared = f.bundleBytes("shared");
      const isolated = f.bundleBytes("isolated");
      expect(shared.totalBytes).toBeLessThanOrEqual(isolated.totalBytes);
      const same = createFederationModel();
      const hostDeps = names.map((name) => ({ name, bytes: rng.int(1_000, 100_000), version: "1.0.0" }));
      same.registerHost(hostDeps);
      same.registerRemote("r", names.map((name) => ({ name, bytes: rng.int(1_000, 100_000), version: "1.0.0" })));
      expect(same.bundleBytes("shared")).toEqual({ totalBytes: hostDeps.reduce((a, d) => a + d.bytes, 0), duplicated: [], shared: names });
      for (let r = 0; r < remotes; r++) expect(f.loadRemote(`r${r}`).hostUp).toBe(true);
    }
  });
});

describe("composeLoad", () => {
  it("adds round trips for runtime discovery and bytes for a duplicated framework", () => {
    expect(COMPOSITIONS.map((c) => composeLoad({ rttMs: 100, msPerKB: 5 }, c))).toEqual([
      { kb: 290, requests: 4, ms: 1650 },
      { kb: 310, requests: 6, ms: 1950 },
      { kb: 310, requests: 6, ms: 1750 },
      { kb: 410, requests: 6, ms: 2450 },
    ]);
  });
});
