import { describe, expect, it } from "vitest";

describe("Challenge 1: a row that resists past what it can do", () => {
  it("follows the finger up to the limit and at a third of it beyond", async () => {
    // @ts-expect-error challenge
    const { resist } = await import("./swipe-without-fighting-scroll.js");
    expect(resist(0, 90)).toBe(0);
    expect(resist(60, 90)).toBe(60);
    expect(resist(90, 90)).toBe(90);
    expect(resist(150, 90)).toBe(110);
    expect(resist(-150, 90)).toBe(-110);
    // A side with no action has a limit of zero.
    expect(resist(30, 0)).toBe(10);
  });
});

describe("Challenge 2: only one row stays open", () => {
  it("opens one, and closes it on scroll, on a tap elsewhere and when it is removed", async () => {
    // @ts-expect-error challenge
    const { openRow } = await import("./swipe-without-fighting-scroll.js");
    expect(openRow(null, { type: "open", id: "a" })).toBe("a");
    expect(openRow("a", { type: "open", id: "b" })).toBe("b");
    expect(openRow("a", { type: "scroll" })).toBeNull();
    expect(openRow("a", { type: "tap", id: "a" })).toBe("a");
    expect(openRow("a", { type: "tap", id: "b" })).toBeNull();
    expect(openRow("a", { type: "remove", id: "b" })).toBe("a");
    expect(openRow("a", { type: "remove", id: "a" })).toBeNull();
    expect(openRow(null, { type: "scroll" })).toBeNull();
  });
});
