import { describe, expect, it } from "vitest";
import { sri } from "./supply-chain-and-third-party-scripts.js";

describe("Challenge 1 — Subresource Integrity check", () => {
  it("matches against the strongest supported algorithm in the metadata", async () => {
    // @ts-expect-error challenge
    const { verifyIntegrity } = await import("./supply-chain-and-third-party-scripts.js");
    const body = "console.log('lib v2')";
    const other = "console.log('lib v3')";
    expect(verifyIntegrity(body, sri(body))).toBe(true);
    expect(verifyIntegrity(other, sri(body))).toBe(false);
    expect(verifyIntegrity(body, `${sri(body, "sha256")} ${sri(other, "sha512")}`)).toBe(false);
    expect(verifyIntegrity(body, `${sri(other, "sha256")} ${sri(body, "sha512")}`)).toBe(true);
    expect(verifyIntegrity(body, `${sri(other)}   ${sri(body)}`)).toBe(true);
    expect(verifyIntegrity(body, `${sri(body)}?ct=text/javascript`)).toBe(true);
    expect(verifyIntegrity(body, `md5-abc ${sri(other, "sha256")}`)).toBe(false);
    expect(verifyIntegrity(body, "md5-abc sha1-def")).toBe(true);
    expect(verifyIntegrity(body, "")).toBe(true);
  });
});

describe("Challenge 2 — dependency confusion", () => {
  it("never resolves an internal name from the public registry", async () => {
    // @ts-expect-error challenge
    const { createResolver } = await import("./supply-chain-and-third-party-scripts.js");
    const resolve = createResolver({
      privateScopes: ["@acme"],
      privateNames: ["acme-utils"],
      registries: {
        private: { "acme-utils": ["1.4.2", "1.3.0"], "@acme/ui": ["2.1.0", "2.0.5"] },
        public: { "acme-utils": ["1.9.9", "99.0.0"], "@acme/ui": ["2.9.0"], "@acme/new": ["1.0.0"], lodash: ["4.17.21", "4.17.20", "5.0.0"], react: ["18.3.1", "19.0.0"] },
      },
    });
    expect(resolve("acme-utils", "^1.0.0")).toEqual({ registry: "private", version: "1.4.2" });
    expect(resolve("@acme/ui", "^2.0.0")).toEqual({ registry: "private", version: "2.1.0" });
    expect(resolve("@acme/new", "^1.0.0")).toBe(null);
    expect(resolve("lodash", "^4.17.0")).toEqual({ registry: "public", version: "4.17.21" });
    expect(resolve("react", "^18.0.0")).toEqual({ registry: "public", version: "18.3.1" });
    expect(resolve("acme-utils", "^2.0.0")).toBe(null);
    expect(resolve("left-pad", "^1.0.0")).toBe(null);
  });
});
