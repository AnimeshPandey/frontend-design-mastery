import { describe, expect, it } from "vitest";
import { createStore, saveWithOutbox, type Event } from "./outbox-that-survives-a-crash.js";

const event = (id: string, order: string, version: number): Event => ({ id, order, version });

describe("Challenge 1: one stuck order does not stop the others", () => {
  it("holds back later events of the failing order only", async () => {
    // @ts-expect-error challenge
    const { relayByOrder } = await import("./outbox-that-survives-a-crash.js");
    const store = createStore();
    for (const e of [event("a1", "a", 1), event("b1", "b", 1), event("a2", "a", 2), event("c1", "c", 1)]) saveWithOutbox(store, e);
    const sent: string[] = [];
    let down = true;
    const broker = {
      publish: (e: Event) => {
        if (down && e.id === "a1") throw new Error("broker refused it");
        sent.push(e.id);
      },
    };
    expect(relayByOrder(store, broker)).toBe(2);
    expect(sent).toEqual(["b1", "c1"]);
    down = false;
    expect(relayByOrder(store, broker)).toBe(2);
    expect(sent).toEqual(["b1", "c1", "a1", "a2"]);
  });
});

describe("Challenge 2: ignore an event that is older than what you have", () => {
  it("applies only newer versions of each order", async () => {
    // @ts-expect-error challenge
    const { createVersionedConsumer } = await import("./outbox-that-survives-a-crash.js");
    const consumer = createVersionedConsumer();
    expect(consumer.handle(event("a2", "a", 2))).toBe(true);
    expect(consumer.handle(event("a1", "a", 1))).toBe(false);
    expect(consumer.handle(event("a2", "a", 2))).toBe(false);
    expect(consumer.handle(event("b1", "b", 1))).toBe(true);
    expect(consumer.handle(event("a3", "a", 3))).toBe(true);
    expect(consumer.version("a")).toBe(3);
  });
});
