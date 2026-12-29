import { describe, expect, it } from "vitest";

describe("Challenge 1: let people remap a shortcut", () => {
  const current = { search: "mod+k", inbox: "g i", star: "s" };

  it("returns the new set, or says which command already has the keys", async () => {
    // @ts-expect-error challenge
    const { remap } = await import("./keyboard-shortcuts.js");
    expect(remap(current, "star", "mod+d", "other")).toEqual({ ok: true, keys: { ...current, star: "mod+d" } });
    // Same keys written another way.
    expect(remap(current, "star", "Ctrl+K", "other")).toEqual({ ok: false, clashesWith: "search" });
    // A first key of a sequence clashes with the sequence, both ways round.
    expect(remap(current, "star", "g", "other")).toEqual({ ok: false, clashesWith: "inbox" });
    expect(remap(current, "search", "g i x", "other")).toEqual({ ok: false, clashesWith: "inbox" });
    // Giving a command the keys it already has is not a clash.
    expect(remap(current, "star", "s", "other")).toEqual({ ok: true, keys: current });
    // Empty keys turn the shortcut off.
    expect(remap(current, "star", "", "other")).toEqual({ ok: true, keys: { search: "mod+k", inbox: "g i" } });
    expect(current.star).toBe("s");
  });
});

describe("Challenge 2: hold a key to pan", () => {
  it("starts once, ends on the same physical key, and lets go when focus is lost", async () => {
    // @ts-expect-error challenge
    const { createHold } = await import("./keyboard-shortcuts.js");
    const log: string[] = [];
    const hold = createHold("Space", { start: () => log.push("start"), stop: () => log.push("stop") });
    hold.down({ key: " ", code: "Space", inTextField: true });
    hold.down({ key: " ", code: "KeyA" });
    expect(log).toEqual([]);
    hold.down({ key: " ", code: "Space" });
    hold.down({ key: " ", code: "Space", repeat: true });
    hold.down({ key: " ", code: "Space" });
    // Shift went down while holding, so the character changed. The key did not.
    hold.up({ key: "\u00a0", code: "Space" });
    hold.up({ key: " ", code: "Space" });
    expect(log).toEqual(["start", "stop"]);
    hold.down({ key: " ", code: "Space" });
    // No keyup arrives after switching to another window.
    hold.cancel();
    hold.cancel();
    expect(log).toEqual(["start", "stop", "start", "stop"]);
  });
});
