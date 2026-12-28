import { describe, expect, it } from "vitest";
import {
  Crash,
  createConsumer,
  createStore,
  publishThenSave,
  relay,
  saveThenPublish,
  saveWithOutbox,
  type Event,
} from "./outbox-that-survives-a-crash.js";

const event = (id: string, order: string, version = 1): Event => ({ id, order, version });
const collect = () => {
  const sent: Event[] = [];
  return { sent, publish: (e: Event) => void sent.push(e) };
};

describe("two writes to two systems", () => {
  it("publishing first can announce an order that does not exist", () => {
    const store = createStore();
    const broker = collect();
    expect(() => publishThenSave(store, broker, event("e1", "o1"), true)).toThrow(Crash);
    expect([store.orders.size, broker.sent.length]).toEqual([0, 1]);
  });

  it("saving first can lose the announcement", () => {
    const store = createStore();
    const broker = collect();
    expect(() => saveThenPublish(store, broker, event("e1", "o1"), true)).toThrow(Crash);
    expect([store.orders.size, broker.sent.length]).toEqual([1, 0]);
  });
});

describe("the outbox", () => {
  it("writes both or neither", () => {
    const store = createStore();
    expect(() => saveWithOutbox(store, event("e1", "o1"), true)).toThrow(Crash);
    expect([store.orders.size, store.outbox.length]).toEqual([0, 0]);
    saveWithOutbox(store, event("e1", "o1"));
    expect([store.orders.size, store.outbox.length]).toEqual([1, 1]);
  });

  it("publishes in order, once per row when nothing dies", () => {
    const store = createStore();
    const broker = collect();
    saveWithOutbox(store, event("e1", "o1", 1));
    saveWithOutbox(store, event("e2", "o1", 2));
    expect(relay(store, broker)).toBe(2);
    expect(relay(store, broker)).toBe(0);
    expect(broker.sent.map((e) => e.id)).toEqual(["e1", "e2"]);
  });

  it("sends again after dying before the mark, and the consumer applies it once", () => {
    const store = createStore();
    const consumer = createConsumer();
    let deliveries = 0;
    const broker = { publish: (e: Event) => void (deliveries++, consumer.handle(e)) };
    saveWithOutbox(store, event("e1", "o1"));
    expect(() => relay(store, broker, { diesBeforeMark: true })).toThrow(Crash);
    relay(store, broker);
    expect([deliveries, consumer.applied.length]).toEqual([2, 1]);
  });

  it("property: after any crashes and a final clean relay, every committed order is applied exactly once", () => {
    let seed = 3;
    const next = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let run = 0; run < 200; run++) {
      const store = createStore();
      const consumer = createConsumer();
      const broker = { publish: (e: Event) => void consumer.handle(e) };
      for (let i = 0; i < 8; i++) {
        try {
          saveWithOutbox(store, event(`e${i}`, `o${i}`), next(4) === 0);
          relay(store, broker, { diesBeforeMark: next(3) === 0 });
        } catch (error) {
          expect(error).toBeInstanceOf(Crash);
        }
      }
      relay(store, broker);
      expect(consumer.applied.map((e) => e.order).sort()).toEqual([...store.orders.keys()].sort());
    }
  });
});
