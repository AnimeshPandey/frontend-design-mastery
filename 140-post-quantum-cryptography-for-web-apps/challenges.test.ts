import { describe, expect, it } from "vitest";

describe("Challenge 1: Mosca's inequality for each kind of data", () => {
  it("flags data whose shelf life plus migration time exceeds the years until a quantum computer", async () => {
    // @ts-expect-error challenge
    const { moscaAtRisk } = await import("./post-quantum-cryptography-for-web-apps.js");
    const classes = [
      { name: "tokens", shelf: 0 },
      { name: "messages", shelf: 10 },
      { name: "health", shelf: 30 },
      { name: "orders", shelf: 3 },
    ];
    expect(moscaAtRisk(classes, 5, 12)).toEqual([
      { name: "health", gap: 23 },
      { name: "messages", gap: 3 },
    ]);
    expect(moscaAtRisk(classes, 7, 10)).toEqual([
      { name: "health", gap: 27 },
      { name: "messages", gap: 7 },
    ]);
    expect(moscaAtRisk(classes, 2, 40)).toEqual([]);
  });

  it("treats equality as safe and breaks gap ties by name", async () => {
    // @ts-expect-error challenge
    const { moscaAtRisk } = await import("./post-quantum-cryptography-for-web-apps.js");
    const classes = [
      { name: "b", shelf: 4 },
      { name: "a", shelf: 4 },
      { name: "edge", shelf: 3 },
    ];
    expect(moscaAtRisk(classes, 2, 5)).toEqual([
      { name: "a", gap: 1 },
      { name: "b", gap: 1 },
    ]);
    expect(moscaAtRisk([], 2, 5)).toEqual([]);
  });
});

describe("Challenge 2: split a large token across cookies and join it back", () => {
  it("keeps a value that fits, and splits one that does not into as few chunks as possible", async () => {
    // @ts-expect-error challenge
    const { chunkCookie } = await import("./post-quantum-cryptography-for-web-apps.js");
    expect(chunkCookie("s", "abc", 10)).toEqual([{ name: "s", value: "abc" }]);
    expect(chunkCookie("s", "x".repeat(8), 10)).toEqual([{ name: "s", value: "x".repeat(8) }]);
    const four = chunkCookie("s", "x".repeat(20), 10);
    expect(four.map((c: { name: string }) => c.name)).toEqual(["s.0", "s.1", "s.2", "s.3"]);
    expect(four.map((c: { value: string }) => c.value.length)).toEqual([6, 6, 6, 2]);
    const twelve = chunkCookie("s", "y".repeat(70), 10);
    expect(twelve.map((c: { value: string }) => c.value.length)).toEqual([6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 5, 5]);
    expect(() => chunkCookie("session", "z".repeat(100), 9)).toThrow(/limit/);
  });

  it("joins chunks in order, prefers a whole cookie, and refuses gaps", async () => {
    // @ts-expect-error challenge
    const { joinCookies } = await import("./post-quantum-cryptography-for-web-apps.js");
    expect(joinCookies({ "s.1": "cd", "s.0": "ab", other: "x" }, "s")).toBe("abcd");
    expect(joinCookies({ s: "whole", "s.0": "old" }, "s")).toBe("whole");
    expect(joinCookies({ "s.0": "ab", "s.2": "cd" }, "s")).toBeUndefined();
    expect(joinCookies({ "s.1": "cd" }, "s")).toBeUndefined();
    expect(joinCookies({}, "s")).toBeUndefined();
  });
});
