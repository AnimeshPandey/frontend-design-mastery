export type Event = { id: string; order: string; version: number };
export type Row = Event & { sent: boolean };

/** One database. `saveWithOutbox` writes the order and the row, or neither. */
export type Store = {
  orders: Map<string, number>;
  outbox: Row[];
};

export type Broker = { publish(event: Event): void };

/** The process died. Nothing after the line that threw this has run. */
export class Crash extends Error {}

export const createStore = (): Store => ({ orders: new Map(), outbox: [] });

/** First design: tell the world, then save. */
export function publishThenSave(store: Store, broker: Broker, event: Event, dies = false): void {
  broker.publish(event);
  if (dies) throw new Crash();
  store.orders.set(event.order, event.version);
}

/** Second design: save, then tell the world. */
export function saveThenPublish(store: Store, broker: Broker, event: Event, dies = false): void {
  store.orders.set(event.order, event.version);
  if (dies) throw new Crash();
  broker.publish(event);
}

/** Third design, step one: the order and the event are written in one transaction. */
export function saveWithOutbox(store: Store, event: Event, dies = false): void {
  if (dies) throw new Crash(); // before the commit, so neither is written
  store.orders.set(event.order, event.version);
  store.outbox.push({ ...event, sent: false });
}

/** Step two: a relay publishes what has not been sent, oldest first. It can die before marking. */
export function relay(store: Store, broker: Broker, { diesBeforeMark = false } = {}): number {
  let sent = 0;
  for (const row of store.outbox) {
    if (row.sent) continue;
    broker.publish({ id: row.id, order: row.order, version: row.version });
    if (diesBeforeMark) throw new Crash();
    row.sent = true;
    sent++;
  }
  return sent;
}

/** A consumer that applies each event once, by remembering ids. */
export function createConsumer() {
  const seen = new Set<string>();
  const applied: Event[] = [];
  return {
    applied,
    handle(event: Event): boolean {
      if (seen.has(event.id)) return false;
      seen.add(event.id);
      applied.push(event);
      return true;
    },
  };
}

/** Solution 1: like relay, but a failing event holds back only the later events of its own order. */
export function relayByOrder(store: Store, broker: Broker): number {
  const stuck = new Set<string>();
  let sent = 0;
  for (const row of store.outbox) {
    if (row.sent || stuck.has(row.order)) continue;
    try {
      broker.publish({ id: row.id, order: row.order, version: row.version });
    } catch {
      stuck.add(row.order);
      continue;
    }
    row.sent = true;
    sent++;
  }
  return sent;
}

/** Solution 2: apply an event only if it is newer than what is held for its order. */
export function createVersionedConsumer() {
  const versions = new Map<string, number>();
  return {
    handle(event: Event): boolean {
      if (event.version <= (versions.get(event.order) ?? 0)) return false;
      versions.set(event.order, event.version);
      return true;
    },
    version: (order: string): number => versions.get(order) ?? 0,
  };
}
