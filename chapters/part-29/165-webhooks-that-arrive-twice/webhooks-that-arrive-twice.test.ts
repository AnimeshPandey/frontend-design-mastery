import { describe, expect, it } from "vitest";
import { createNaiveReceiver, createReceiver, sign, verify, type Delivery, type Order } from "./webhooks-that-arrive-twice.js";

const secret = `whsec_${Buffer.from("a test secret that is long enough").toString("base64")}`;
const next = `whsec_${Buffer.from("the next secret, also long enough").toString("base64")}`;
const delivery = (order: Order, at = 1000, key = secret): Delivery => {
  const id = `msg_${order.id}_${order.version}`;
  const body = JSON.stringify(order);
  return { id, timestamp: at, body, signature: sign(key, id, at, body) };
};
const paid: Order = { id: "o1", version: 2, status: "paid" };

describe("verify", () => {
  it("accepts a fresh, unchanged delivery", () => {
    expect(verify([secret], delivery(paid), 1100)).toBe("ok");
  });

  it("refuses a changed body, a changed id and a changed time", () => {
    const d = delivery(paid);
    expect(verify([secret], { ...d, body: d.body.replace("paid", "refunded") }, 1000)).toBe("bad signature");
    expect(verify([secret], { ...d, id: "msg_other" }, 1000)).toBe("bad signature");
    expect(verify([secret], { ...d, timestamp: 1001 }, 1000)).toBe("bad signature");
  });

  it("refuses the same bytes once they are old", () => {
    expect(verify([secret], delivery(paid), 1300)).toBe("ok");
    expect(verify([secret], delivery(paid), 1301)).toBe("stale");
  });

  it("works while a secret is being changed", () => {
    const both = { ...delivery(paid), signature: `${delivery(paid).signature} ${delivery(paid, 1000, next).signature}` };
    expect(verify([secret], both, 1000)).toBe("ok");
    expect(verify([next], both, 1000)).toBe("ok");
    expect(verify([next], delivery(paid), 1000)).toBe("bad signature");
  });

  it("refuses to work with an empty or short secret", () => {
    for (const bad of ["", "whsec_", "!!!!", `whsec_${Buffer.from("short").toString("base64")}`]) {
      expect(() => verify([bad], delivery(paid), 1000)).toThrow("missing or too short");
      expect(() => createReceiver([bad])).toThrow();
    }
    expect(() => createReceiver([])).toThrow("no webhook secret");
  });

  it("treats a time that is not a number as stale", () => {
    expect(verify([secret], delivery(paid, Number.NaN), 1000)).toBe("stale");
  });

  it("does not throw on a signature of the wrong length", () => {
    expect(verify([secret], { ...delivery(paid), signature: "v1,short" }, 1000)).toBe("bad signature");
  });
});

describe("createReceiver", () => {
  it("answers 200 for a repeat and acts once", () => {
    const receiver = createReceiver([secret]);
    expect(receiver.receive(delivery(paid), 1000)).toBe(200);
    expect(receiver.receive(delivery(paid, 1060), 1060)).toBe(200);
    receiver.work();
    expect(receiver.shop.parcels).toEqual(["o1"]);
  });

  it("does nothing slow before it answers", () => {
    const receiver = createReceiver([secret]);
    receiver.receive(delivery(paid), 1000);
    expect(receiver.shop.parcels).toEqual([]);
  });

  it("ignores older news that arrives late", () => {
    const receiver = createReceiver([secret]);
    receiver.receive(delivery({ id: "o1", version: 3, status: "refunded" }), 1000);
    receiver.receive(delivery(paid), 1000);
    receiver.work();
    expect(receiver.shop.orders.get("o1")?.status).toBe("refunded");
    expect(receiver.shop.parcels).toEqual([]);
  });

  it("does not mark a delivery as seen when it cannot read it", () => {
    const receiver = createReceiver([secret]);
    for (const body of ["not json", "null", '{"id":"o1"}']) {
      const bad = { id: "msg_bad", timestamp: 1000, body, signature: sign(secret, "msg_bad", 1000, body) };
      expect(receiver.receive(bad, 1000)).toBe(400);
      expect(receiver.receive(bad, 1000)).toBe(400);
    }
    receiver.work();
    expect(receiver.shop.orders.size).toBe(0);
  });

  it("stores nothing from a forged delivery", () => {
    const receiver = createReceiver([secret]);
    expect(receiver.receive(delivery(paid, 1000, next), 1000)).toBe(400);
    receiver.work();
    expect(receiver.shop.orders.size).toBe(0);
  });
});

describe("createNaiveReceiver", () => {
  it("ships twice for one payment", () => {
    const receiver = createNaiveReceiver();
    receiver.receive(delivery(paid));
    receiver.receive(delivery(paid));
    expect(receiver.shop.parcels).toEqual(["o1", "o1"]);
  });
});

describe("property: the order of arrival does not matter to the state", () => {
  const events: Order[] = [
    { id: "o1", version: 1, status: "created" },
    paid,
    { id: "o1", version: 3, status: "refunded" },
  ];
  it("ends refunded with at most one parcel, for every order of arrival, repeats included", () => {
    const orders = (left: Order[], taken: Order[] = []): Order[][] =>
      left.length === 0 ? [taken] : left.flatMap((e, i) => orders(left.filter((_, j) => j !== i), [...taken, e]));
    for (const arrival of orders([...events, paid])) {
      const receiver = createReceiver([secret]);
      for (const event of arrival) {
        receiver.receive(delivery(event), 1000);
        receiver.work();
      }
      expect(receiver.shop.orders.get("o1")?.status).toBe("refunded");
      expect(receiver.shop.parcels.length).toBeLessThanOrEqual(1);
    }
  });
});
