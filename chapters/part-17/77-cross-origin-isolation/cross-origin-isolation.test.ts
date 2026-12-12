import { describe, expect, it } from "vitest";
import { FIXES, FLOWS, PAGE, brokenFlows, fixed, isolated, load, type Coep, type Coop, type Resource } from "./cross-origin-isolation.js";

describe("isolation", () => {
  it("needs COOP same-origin and a COEP that is not unsafe-none", () => {
    const coops: Coop[] = ["unsafe-none", "same-origin-allow-popups", "same-origin"];
    const coeps: Coep[] = ["unsafe-none", "require-corp", "credentialless"];
    const yes = coops.flatMap((o) => coeps.filter((e) => isolated(o, e)).map((e) => `${o}/${e}`));
    expect(yes).toEqual(["same-origin/require-corp", "same-origin/credentialless"]);
    expect(brokenFlows("same-origin", FLOWS)).toBe(2);
    expect(brokenFlows("same-origin-allow-popups", FLOWS)).toBe(0);
  });
});

describe("subresources", () => {
  it("applies CORP, CORS and iframe rules", () => {
    const img = (corp?: Resource["corp"], site: Resource["site"] = "cross-site"): Resource => ({ name: "x", kind: "img", site, mode: "no-cors", cors: false, corp });
    expect(load(img(), "require-corp")).toBe("blocked");
    expect(load(img("same-site"), "require-corp")).toBe("blocked");
    expect(load(img("same-site", "same-site"), "require-corp")).toBe("ok");
    expect(load(img(), "credentialless")).toBe("ok");
    expect(load({ ...img(), needsCredentials: true }, "credentialless")).toBe("loads without cookies");
    expect(load({ ...img(), mode: "cors", cors: false }, "credentialless")).toBe("blocked");
  });

  it("property: COEP never blocks same-origin resources, and every fix unblocks its resource in both modes", () => {
    for (const coep of ["require-corp", "credentialless"] as Coep[]) {
      for (const r of PAGE) {
        if (r.site === "same-origin") expect(load(r, coep)).toBe("ok");
        if (load(r, "require-corp") === "blocked") expect(FIXES[r.name]).toBeDefined();
      }
      expect(fixed(PAGE).filter((r) => load(r, coep) !== "ok")).toEqual([]);
      for (const r of PAGE) expect(load(r, "unsafe-none")).toBe("ok");
    }
  });
});
