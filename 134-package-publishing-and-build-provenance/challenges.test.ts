import { describe, expect, it } from "vitest";

const H = 3_600_000;
const v = (version: string, hoursAgo: number) => ({ version, publishedAt: 1_000 * H - hoursAgo * H });
const opts = (minimumReleaseAgeMinutes: number, exempt = false) => ({ now: 1_000 * H, minimumReleaseAgeMinutes, exempt });

describe("Challenge 1: pick a version with a minimum release age", () => {
  const versions = [v("1.2.3", 500), v("1.4.0", 100), v("1.4.1", 2), v("2.0.0", 300), v("1.5.0-beta.1", 200), v("1.3.9", 50)];

  it("takes the highest caret match old enough to install", async () => {
    // @ts-expect-error challenge
    const { pickVersion } = await import("./package-publishing-and-build-provenance.js");
    expect(pickVersion(versions, "^1.2.0", opts(0))).toBe("1.4.1");
    expect(pickVersion(versions, "^1.2.0", opts(1440))).toBe("1.4.0");
    expect(pickVersion(versions, "^1.2.0", opts(10080))).toBe("1.2.3");
    expect(pickVersion(versions, "^1.2.0", opts(10080, true))).toBe("1.4.1");
    expect(pickVersion(versions, "^1.2.0", opts(60 * 600))).toBeNull();
    expect(pickVersion(versions, "1.3.9", opts(1440))).toBe("1.3.9");
    expect(pickVersion(versions, "1.4.1", opts(1440))).toBeNull();
  });

  it("follows the caret rules below 1.0.0 and compares numerically", async () => {
    // @ts-expect-error challenge
    const { pickVersion } = await import("./package-publishing-and-build-provenance.js");
    const zero = [v("0.2.3", 10), v("0.2.10", 10), v("0.3.0", 10), v("0.0.3", 10), v("0.0.4", 10)];
    expect(pickVersion(zero, "^0.2.3", opts(0))).toBe("0.2.10");
    expect(pickVersion(zero, "^0.0.3", opts(0))).toBe("0.0.3");
    expect(pickVersion(zero, "^0.2.11", opts(0))).toBeNull();
    expect(pickVersion([v("1.10.0", 5), v("1.9.0", 5)], "^1.0.0", opts(0))).toBe("1.10.0");
  });
});

describe("Challenge 2: find versions that weaken their trust evidence", () => {
  it("refuses a version when any earlier release had stronger evidence", async () => {
    // @ts-expect-error challenge
    const { trustDowngrades } = await import("./package-publishing-and-build-provenance.js");
    const h = (version: string, publishedAt: number, evidence: string) => ({ version, publishedAt, evidence });
    expect(
      trustDowngrades([
        h("1.0.2", 3, "provenance"),
        h("1.0.0", 1, "none"),
        h("1.0.1", 2, "trusted-publisher"),
        h("0.9.9", 4, "trusted-publisher"),
        h("1.0.3", 5, "none"),
      ]),
    ).toEqual(["1.0.2", "1.0.3"]);
    expect(trustDowngrades([h("1.0.0", 1, "none"), h("1.1.0", 2, "provenance"), h("1.2.0", 3, "trusted-publisher")])).toEqual([]);
    expect(trustDowngrades([])).toEqual([]);
  });
});
