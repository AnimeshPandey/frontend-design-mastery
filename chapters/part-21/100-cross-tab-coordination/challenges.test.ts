import { describe, expect, it } from "vitest";

const ev = (s: string) => s.split(" ").map((x) => ({ type: x.startsWith("+") ? "open" : x.startsWith("-") ? "close" : "steal", tab: x.slice(1) }));

describe("Challenge 1 — leader election with Web Locks queue semantics", () => {
  it("hands the lock to the tab that has waited longest", async () => {
    // @ts-expect-error challenge
    const { electLeader } = await import("./cross-tab-coordination.js");
    expect(electLeader(ev("+a +b +c -a -b"))).toEqual(["a", "a", "a", "b", "c"]);
    expect(electLeader(ev("+a +b +c -b -a"))).toEqual(["a", "a", "a", "a", "c"]);
    expect(electLeader(ev("+a -a +b"))).toEqual(["a", null, "b"]);
  });

  it("lets a tab steal the lock and sends the old leader to the back of the queue", async () => {
    // @ts-expect-error challenge
    const { electLeader } = await import("./cross-tab-coordination.js");
    expect(electLeader(ev("+a +b +c !c -c -b -a"))).toEqual(["a", "a", "a", "c", "b", "a", null]);
    expect(electLeader(ev("+a +b !a -a"))).toEqual(["a", "a", "a", "b"]);
  });
});

describe("Challenge 2 — show each notification once across tabs", () => {
  const notes = [
    { tab: "c", id: "m1", t: 120 },
    { tab: "a", id: "m1", t: 100 },
    { tab: "b", id: "m1", t: 103 },
    { tab: "b", id: "m2", t: 200 },
    { tab: "b", id: "m2", t: 250 },
    { tab: "a", id: "m3", t: 300 },
  ];

  it("suppresses a notification another tab has claimed, once the claim has reached this tab", async () => {
    // @ts-expect-error challenge
    const { dedupe } = await import("./cross-tab-coordination.js");
    expect(dedupe(notes, ["m3"], 10)).toEqual([
      { tab: "a", id: "m1" },
      { tab: "b", id: "m1" },
      { tab: "b", id: "m2" },
    ]);
  });

  it("shows exactly one copy when claims arrive at once, the first tab in name order winning a tie", async () => {
    // @ts-expect-error challenge
    const { dedupe } = await import("./cross-tab-coordination.js");
    expect(dedupe(notes, ["m3"], 0)).toEqual([
      { tab: "a", id: "m1" },
      { tab: "b", id: "m2" },
    ]);
    expect(dedupe([{ tab: "b", id: "x", t: 5 }, { tab: "a", id: "x", t: 5 }], [], 0)).toEqual([{ tab: "a", id: "x" }]);
  });
});
