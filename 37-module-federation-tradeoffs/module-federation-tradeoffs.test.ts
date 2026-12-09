import { describe, expect, it } from "vitest";
import { createFederationModel } from "./module-federation-tradeoffs.js";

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
