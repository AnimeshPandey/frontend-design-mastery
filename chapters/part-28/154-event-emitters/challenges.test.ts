import { describe, expect, it } from "vitest";

describe("Challenge 1: waitFor", () => {
  it("resolves with the next value and leaves no listener behind", async () => {
    // @ts-expect-error challenge
    const { waitFor, createEmitter } = await import("./event-emitters.js");
    const emitter = createEmitter();
    const next = waitFor(emitter, "save");
    emitter.emit("save", 42);
    expect(await next).toBe(42);
    expect(emitter.count("save")).toBe(0);
  });

  it("rejects and unsubscribes when the signal aborts", async () => {
    // @ts-expect-error challenge
    const { waitFor, createEmitter } = await import("./event-emitters.js");
    const emitter = createEmitter();
    const controller = new AbortController();
    const next = waitFor(emitter, "save", controller.signal);
    controller.abort(new Error("gone"));
    await expect(next).rejects.toThrow("gone");
    expect(emitter.count("save")).toBe(0);
    await expect(waitFor(emitter, "save", controller.signal)).rejects.toThrow("gone");
    expect(emitter.count("save")).toBe(0);
  });
});

describe("Challenge 2: withAny", () => {
  it("tells one handler about every event, and can stop", async () => {
    // @ts-expect-error challenge
    const { withAny, createEmitter } = await import("./event-emitters.js");
    const emitter = withAny(createEmitter());
    const seen: string[] = [];
    emitter.on("save", (n: number) => seen.push(`save ${n}`));
    const stop = emitter.onAny((name: string, value: unknown) => seen.push(`any ${name} ${value}`));
    emitter.emit("save", 1);
    emitter.emit("open", 2);
    stop();
    emitter.emit("save", 3);
    expect(seen).toEqual(["any save 1", "save 1", "any open 2", "save 3"]);
  });
});
