import { describe, expect, it } from "vitest";

const doc = { id: "a1", orgId: "north", ownerId: "north-editor", title: "plan", status: "draft" as const };
const guest = { userId: "gwen", orgId: "south", role: "viewer" as const };

describe("Challenge 1: share one document with an outsider", () => {
  it("allows reading until the share expires, and nothing else", async () => {
    // @ts-expect-error challenge
    const { canWithShares } = await import("./authorization-on-every-object.js");
    const shares = [{ docId: "a1", userId: "gwen", expiresAt: 100 }];
    expect(canWithShares(guest, "read", doc, shares, 99)).toBe(true);
    expect(canWithShares(guest, "read", doc, shares, 100)).toBe(false);
    expect(canWithShares(guest, "update", doc, shares, 50)).toBe(false);
    expect(canWithShares(guest, "read", { ...doc, id: "a2" }, shares, 50)).toBe(false);
    expect(canWithShares({ ...guest, userId: "hal" }, "read", doc, shares, 50)).toBe(false);
  });
});

describe("Challenge 2: notice someone walking the ids", () => {
  it("names callers who were refused many different ids in a short time", async () => {
    // @ts-expect-error challenge
    const { findProbers } = await import("./authorization-on-every-object.js");
    const refused = (userId: string, id: string, at: number) => ({ userId, id, status: 404, at });
    const entries = [
      ...["d1", "d2", "d3"].map((id, i) => refused("walker", id, i * 10)),
      ...[0, 10, 20].map((at) => refused("stale-link", "d9", at)),
      ...["d1", "d2", "d3"].map((id, i) => refused("slow", id, i * 100)),
      { userId: "busy", id: "d1", status: 200, at: 0 },
    ];
    expect(findProbers(entries, { windowSeconds: 60, atLeast: 3 })).toEqual(["walker"]);
  });
});
