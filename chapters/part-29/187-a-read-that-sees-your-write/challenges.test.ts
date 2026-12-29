import { describe, expect, it } from "vitest";

describe("Challenge 1: which server may answer this read", () => {
  it("takes the least busy replica that has the write, and says when the write is gone", async () => {
    // @ts-expect-error challenge
    const { pickServer } = await import("./a-read-that-sees-your-write.js");
    const copies = [
      { name: "a", timeline: 1, lsn: 120, busy: 7 },
      { name: "b", timeline: 1, lsn: 140, busy: 3 },
      { name: "c", timeline: 1, lsn: 90, busy: 0 },
    ];
    expect(pickServer({ timeline: 1, lsn: 100 }, copies)).toBe("b");
    expect(pickServer({ timeline: 1, lsn: 80 }, copies)).toBe("c");
    expect(pickServer({ timeline: 1, lsn: 150 }, copies)).toBe("primary");
    const after = [{ name: "b", timeline: 2, lsn: 200, busy: 1 }];
    const forks = new Map([[2, 130]]);
    expect(pickServer({ timeline: 1, lsn: 135 }, after, forks)).toBe("lost");
    expect(pickServer({ timeline: 1, lsn: 125 }, after, forks)).toBe("b");
  });
});

describe("Challenge 2: how long to pin a user to the primary", () => {
  it("gives the shortest pin that keeps old pages within the share you allow", async () => {
    // @ts-expect-error challenge
    const { pinFor } = await import("./a-read-that-sees-your-write.js");
    const reads = [
      { sinceWriteMs: 100, lagMs: 500 },
      { sinceWriteMs: 300, lagMs: 500 },
      { sinceWriteMs: 900, lagMs: 500 },
      { sinceWriteMs: 2_000, lagMs: 3_000 },
      { sinceWriteMs: 2_500, lagMs: 100 },
    ];
    expect(pinFor(reads, 0)).toBe(2_001);
    expect(pinFor(reads, 0.2)).toBe(301);
    expect(pinFor(reads, 0.4)).toBe(101);
    expect(pinFor(reads, 0.6)).toBe(0);
  });
});
