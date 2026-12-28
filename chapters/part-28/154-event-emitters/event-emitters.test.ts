import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { createEmitter, createLiveEmitter, type Emitter } from "./event-emitters.js";

type Events = { save: number };

function calls(emitter: Emitter<Events>, setup: (log: (s: string) => () => void) => void) {
  const out: string[] = [];
  setup((label) => () => void out.push(label));
  emitter.emit("save", 1);
  return out;
}

describe("the live array", () => {
  it("skips the listener after one that removes itself", () => {
    const emitter = createLiveEmitter<Events>();
    const out = calls(emitter, (log) => {
      emitter.once("save", log("a"));
      emitter.on("save", log("b"));
    });
    expect(out).toEqual(["a"]);
  });

  it("removes the wrong listener when off is given a once listener", () => {
    const emitter = createLiveEmitter<Events>();
    const once = () => {};
    emitter.once("save", once);
    emitter.on("save", () => {});
    emitter.off("save", once);
    const out = calls(emitter, () => {});
    expect(emitter.count("save")).toBe(0);
    expect(out).toEqual([]);
  });
});

describe("createEmitter", () => {
  it("calls every listener that was there when emit began", () => {
    const emitter = createEmitter<Events>();
    const out = calls(emitter, (log) => {
      const b = log("b");
      emitter.once("save", () => {
        log("a")();
        emitter.off("save", b);
        emitter.on("save", log("late"));
      });
      emitter.on("save", b);
    });
    expect(out).toEqual(["a", "b"]);
    expect(emitter.count("save")).toBe(1);
  });

  it("runs a once listener once when the event is emitted again from inside", () => {
    const emitter = createEmitter<Events>();
    const seen: number[] = [];
    emitter.on("save", (n) => void (n === 1 && emitter.emit("save", 2)));
    emitter.once("save", (n) => seen.push(n));
    emitter.emit("save", 1);
    expect(seen).toEqual([2]);
  });

  it("does not let a fired once remove the listener that was added again", () => {
    const emitter = createEmitter<Events>();
    const listener = () => {};
    emitter.on("save", () => {
      emitter.off("save", listener);
      emitter.on("save", listener);
    });
    emitter.once("save", listener);
    emitter.emit("save", 1);
    expect(emitter.count("save")).toBe(2);
  });

  it("runs the rest when one throws, then reports", () => {
    const emitter = createEmitter<Events>();
    const seen: number[] = [];
    emitter.on("save", () => {
      throw new Error("first");
    });
    emitter.on("save", (n) => seen.push(n));
    expect(() => emitter.emit("save", 7)).toThrow(AggregateError);
    expect(seen).toEqual([7]);
  });

  it("ignores a second copy and removes a once listener by the original", () => {
    const emitter = createEmitter<Events>();
    const listener = () => {};
    emitter.once("save", listener);
    emitter.on("save", listener);
    expect(emitter.count("save")).toBe(1);
    emitter.off("save", listener);
    emitter.off("save", listener);
    expect(emitter.count("save")).toBe(0);
  });
});

it("property: listeners that unsubscribe in any mix never silence each other", () => {
  for (let seed = 1; seed <= 60; seed++) {
    const rng = mulberry32(seed);
    const emitter = createEmitter<Events>();
    const size = rng.int(1, 8);
    const once = Array.from({ length: size }, () => rng.next() < 0.5);
    const seen: number[] = [];
    once.forEach((single, i) => emitter[single ? "once" : "on"]("save", () => seen.push(i)));
    emitter.emit("save", 0);
    expect(seen).toEqual(once.map((_, i) => i));
    expect(emitter.count("save")).toBe(once.filter((single) => !single).length);
  }
});

describe("event types", () => {
  it("refuses a wrong name or payload when the code is compiled", () => {
    type AppEvents = { saved: { id: string }; failed: Error };
    const emitter = createEmitter<AppEvents>();
    const seen: unknown[] = [];
    emitter.on("saved", ({ id }) => seen.push(id));
    emitter.emit("saved", { id: "a1" });
    // @ts-expect-error: a saved event needs an id
    emitter.emit("saved", {});
    // @ts-expect-error: there is no event called "save"
    emitter.emit("save", { id: "a2" });
    expect(seen).toEqual(["a1", undefined]);
  });
});
