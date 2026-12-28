import { result, section, table } from "../../../lib/demo-format.js";
import { createNaiveReceiver, createReceiver, sign, type Delivery, type Order, type Status } from "./webhooks-that-arrive-twice.js";

const secret = `whsec_${Buffer.from("an invented secret for the demo").toString("base64")}`;
const wrong = `whsec_${Buffer.from("what an attacker might guess").toString("base64")}`;

let seed = 7;
const random = () => ((seed = (seed * 48271) % 2147483647), seed / 2147483647);

type Arrival = { at: number; d: Delivery };
const arrivals: Arrival[] = [];
const truth = new Map<string, Status>();

function send(order: Order, at: number, key = secret): Delivery {
  const id = `msg_${order.id}_${order.version}`;
  const body = JSON.stringify(order);
  const d = { id, timestamp: at, body, signature: sign(key, id, at, body) };
  arrivals.push({ at, d });
  return d;
}

// 200 invented orders. Ten are never paid, and every tenth is refunded soon after payment.
for (let n = 1; n <= 200; n++) {
  const id = `o${n}`;
  const start = n * 30;
  const history: Status[] = n > 190 ? ["created"] : n % 10 === 0 ? ["created", "paid", "refunded"] : ["created", "paid"];
  history.forEach((status, i) => {
    const late = random() < 0.15 ? Math.floor(random() * 240) : 0; // held up on the way
    const at = start + i * 20 + late;
    const d = send({ id, version: i + 1, status }, at);
    // The answer was lost, so the provider sends it again, signed at the new time.
    if (random() < 0.08) send(JSON.parse(d.body) as Order, at + 60);
    // Someone who saw a payment go past plays it back an hour later.
    if (status === "paid" && n % 40 === 1) arrivals.push({ at: at + 3600, d });
  });
  truth.set(id, history.at(-1)!);
}
// Three invented payments for orders that were never paid, signed with the wrong secret.
for (const n of [191, 192, 193]) send({ id: `o${n}`, version: 2, status: "paid" }, n * 30 + 40, wrong);

arrivals.sort((a, b) => a.at - b.at);

const paid = [...truth.values()].filter((status) => status !== "created").length;
const rows = [
  ["trusts and applies", createNaiveReceiver()],
  ["checks, records, orders", createReceiver([secret])],
] as const;

const outcomes = rows.map(([name, receiver]) => {
  let refused = 0;
  for (const { at, d } of arrivals) {
    if (receiver.receive(d, at) !== 200) refused++;
    receiver.work();
  }
  const { orders, parcels } = receiver.shop;
  const wrongState = [...truth].filter(([id, status]) => orders.get(id)?.status !== status).length;
  const twice = parcels.length - new Set(parcels).size;
  const unpaid = parcels.filter((id) => truth.get(id) === "created").length;
  const held = [...truth].filter(([id, status]) => status !== "created" && !parcels.includes(id));
  const heldRefunded = held.filter(([, status]) => status === "refunded").length;
  return { name, parcels: parcels.length, twice, unpaid, wrongState, refused, held: held.length, heldRefunded };
});

section(`MODEL: 200 invented orders, ${arrivals.length} deliveries, ${paid} orders paid`);
table(
  ["receiver", "parcels", "sent twice", "never paid", "wrong status", "refused"],
  outcomes.map((o) => [o.name, o.parcels, o.twice, o.unpaid, o.wrongState, o.refused]),
);

const [naive, careful] = outcomes as [(typeof outcomes)[number], (typeof outcomes)[number]];
result([
  `deliveries: ${arrivals.length} for ${[...truth.values()].reduce((n, s) => n + (s === "created" ? 1 : s === "paid" ? 2 : 3), 0)} events`,
  `parcels from the first receiver: ${naive.parcels}, for ${paid} paid orders`,
  `parcels from the second: ${careful.parcels}, none twice`,
  `paid orders it held back: ${careful.held}, of which already refunded: ${careful.heldRefunded}`,
  `orders left in the wrong status: ${naive.wrongState} against ${careful.wrongState}`,
]);
