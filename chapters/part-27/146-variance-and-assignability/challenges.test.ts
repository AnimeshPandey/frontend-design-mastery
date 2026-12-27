import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { score } from "../../../lib/typecheck.js";

const source = () => readFileSync(join(import.meta.dirname, "variance-and-assignability.ts"), "utf8");

describe("Challenge 1: createChannel", () => {
  it("delivers events to subscribers until they leave", async () => {
    // @ts-expect-error challenge
    const { createChannel } = await import("./variance-and-assignability.js");
    const channel = createChannel();
    const seen: number[] = [];
    const leave = channel.subscribe((n: number) => seen.push(n));
    channel.publish(1);
    leave();
    channel.publish(2);
    expect(seen).toEqual([1]);
  });

  it("rejects a subscriber that needs a narrower event", () => {
    const s = score(source(), "createChannel, type Animal, type Dog", [
      { code: "createChannel<Dog>().subscribe((a: Animal) => a.name);", wrong: false },
      { code: 'createChannel<Animal>().publish({ name: "Tom" });', wrong: false },
      { code: "createChannel<Animal>().subscribe((d: Dog) => d.bark());", wrong: true },
      { code: 'createChannel<Dog>().publish({ name: "Tom" });', wrong: true },
    ]);
    expect(s).toEqual({ caught: 2, wrong: 2, falseAlarms: 0 });
  });
});

describe("Challenge 2: sortedByName", () => {
  it("returns a sorted copy", async () => {
    // @ts-expect-error challenge
    const { sortedByName } = await import("./variance-and-assignability.js");
    const input = [{ name: "b" }, { name: "a" }];
    expect(sortedByName(input).map((x: { name: string }) => x.name)).toEqual(["a", "b"]);
    expect(input[0]!.name).toBe("b");
  });

  it("accepts readonly lists and keeps the element type", () => {
    const s = score(source(), "sortedByName, rex, tom, type Dog", [
      { code: "{ const dogs: readonly Dog[] = [rex]; sortedByName(dogs)[0]!.bark(); }", wrong: false },
      { code: "{ const dogs: readonly Dog[] = [rex]; sortedByName(dogs).push(tom); }", wrong: true },
      { code: "sortedByName([1, 2]);", wrong: true },
    ]);
    expect(s).toEqual({ caught: 2, wrong: 2, falseAlarms: 0 });
  });
});
