import { result, section, table } from "../../../lib/demo-format.js";
import {
  Crash,
  createConsumer,
  createStore,
  publishThenSave,
  relay,
  saveThenPublish,
  saveWithOutbox,
  type Broker,
  type Event,
  type Store,
} from "./outbox-that-survives-a-crash.js";

const EVENT: Event = { id: "e1", order: "o1", version: 1 };

type Run = (store: Store, broker: Broker) => void;

/** Runs one story: the step that dies, then whatever still runs after a restart. */
function story(first: Run, afterRestart: Run = () => {}) {
  const store = createStore();
  const consumer = createConsumer();
  const received: Event[] = [];
  const broker: Broker = {
    publish: (event) => {
      received.push(event);
      consumer.handle(event);
    },
  };
  try {
    first(store, broker);
  } catch (error) {
    if (!(error instanceof Crash)) throw error;
  }
  afterRestart(store, broker);
  return { saved: store.orders.size, sent: received.length, applied: consumer.applied.length };
}

const stories: [string, ReturnType<typeof story>][] = [
  ["publish, die, then save", story((s, b) => publishThenSave(s, b, EVENT, true))],
  ["save, die, then publish", story((s, b) => saveThenPublish(s, b, EVENT, true))],
  ["outbox, die before commit", story((s) => saveWithOutbox(s, EVENT, true), (s, b) => void relay(s, b))],
  [
    "outbox, relay dies unmarked",
    story(
      (s, b) => {
        saveWithOutbox(s, EVENT);
        relay(s, b, { diesBeforeMark: true });
      },
      (s, b) => void relay(s, b),
    ),
  ],
];

const verdict = (r: ReturnType<typeof story>) => (r.saved === r.applied ? "they agree" : r.saved > r.applied ? "ORDER NOBODY HEARD OF" : "EVENT WITH NO ORDER");

section("one order, one crash, then a restart");
table(
  ["what happens", "orders saved", "events sent", "events applied", "outcome"],
  stories.map(([name, r]) => [name, String(r.saved), String(r.sent), String(r.applied), verdict(r)]),
);

const broken = stories.filter(([, r]) => r.saved !== r.applied).length;
const twice = stories.at(-1)![1];
result([
  `Writing to two systems left them disagreeing in ${broken} of the 4 stories, both of the ones without an outbox.`,
  `With the outbox, the crash after publishing sent the event ${twice.sent} times and it was applied ${twice.applied} time.`,
]);
