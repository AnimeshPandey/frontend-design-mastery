import { describe, expect, it } from "vitest";

describe("Challenge 1: one floor for each resource", () => {
  it("accepts a write unless a higher token has already reached that same key", async () => {
    // @ts-expect-error challenge
    const { admit } = await import("./lease-that-fences.js");
    const w = (key: string, token: number) => ({ key, token });
    expect(admit([w("a", 5), w("b", 1), w("a", 4), w("a", 5), w("b", 2), w("b", 1), w("c", 0)])).toEqual([
      true, true, false, true, true, false, true,
    ]);
    expect(admit([])).toEqual([]);
  });
});

describe("Challenge 2: a lease log", () => {
  it("answers acquire, renew and release with owners and expiry", async () => {
    // @ts-expect-error challenge
    const { replayLeases } = await import("./lease-that-fences.js");
    const e = (op: string, owner: string, at: number) => ({ op, owner, at });
    const log = [
      e("acquire", "A", 0), // token 1
      e("acquire", "B", 5), // held
      e("renew", "A", 8), // now ends at 18
      e("acquire", "B", 15), // still held
      e("release", "B", 16), // not the holder
      e("renew", "A", 18), // too late: the lease ended at 18
      e("acquire", "B", 18), // token 2
      e("release", "B", 19),
      e("acquire", "A", 19), // token 3
    ];
    expect(replayLeases(log, 10)).toEqual([1, null, true, null, false, false, 2, true, 3]);
  });
});
