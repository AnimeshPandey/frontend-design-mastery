import { describe, expect, it } from "vitest";

describe("Challenge 1 — capability tokens", () => {
  it("mints unforgeable tokens that can only narrow and that revoke along with their children", async () => {
    // @ts-expect-error challenge
    const { createAuthority } = await import("./plugin-and-extension-architecture.js");
    const auth = createAuthority();
    const root = auth.mint(["document.read", "clipboard", "network"]);
    expect([auth.check(root, "clipboard"), auth.check(root, "storage")]).toEqual([true, false]);
    const child = auth.attenuate(root, ["document.read", "storage"]);
    expect([auth.check(child, "document.read"), auth.check(child, "storage"), auth.check(child, "clipboard")]).toEqual([true, false, false]);
    const forged = JSON.parse(JSON.stringify(root));
    expect(auth.check(forged, "clipboard")).toBe(false);
    expect(auth.check({ ...root }, "clipboard")).toBe(false);
    const grandchild = auth.attenuate(child, ["document.read"]);
    auth.revoke(child);
    expect([auth.check(root, "document.read"), auth.check(child, "document.read"), auth.check(grandchild, "document.read")]).toEqual([true, false, false]);
    expect(() => auth.attenuate(child, ["document.read"])).toThrow();
    expect(createAuthority().check(root, "document.read")).toBe(false);
  });
});

describe("Challenge 2 — versioned extension contract", () => {
  it("loads each plugin against the newest host contract its range accepts", async () => {
    // @ts-expect-error challenge
    const { createExtensionHost } = await import("./plugin-and-extension-architecture.js");
    const host = createExtensionHost({
      "1.4.0": ["getText", "setText", "onSave"],
      "2.3.1": ["getText", "applyEdit", "onSave", "showPanel"],
      "2.0.0": ["getText", "applyEdit", "onSave"],
      "3.0.0": ["getDocument", "applyEdit", "onSave", "showPanel"],
    });
    expect(host.load({ name: "old", contract: "^1.2.0", uses: ["getText", "setText"] })).toEqual({ ok: true, contract: "1.4.0", missing: [] });
    expect(host.load({ name: "mid", contract: "^2.1.0", uses: ["getText", "showPanel"] })).toEqual({ ok: true, contract: "2.3.1", missing: [] });
    expect(host.load({ name: "greedy", contract: "^2.4.0", uses: ["getText"] })).toEqual({ ok: false, contract: null, missing: [] });
    expect(host.load({ name: "wrong", contract: "^3.0.0", uses: ["getText", "onSave"] })).toEqual({ ok: false, contract: "3.0.0", missing: ["getText"] });
    expect(host.load({ name: "future", contract: "^4.0.0", uses: [] }).ok).toBe(false);
    expect(host.load({ name: "zero", contract: "^2.0.0", uses: ["applyEdit"] }).contract).toBe("2.3.1");
  });
});
