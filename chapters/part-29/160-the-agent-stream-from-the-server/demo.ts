import { result, section, table } from "../../../lib/demo-format.js";
import { RunLog, frame, problems, readFrames, record, run, type AgentEvent, type Entry, type Step } from "./the-agent-stream-from-the-server.js";

let lookups = 0;
const steps: Step[] = [
  { kind: "text", text: "Let me look. " },
  { kind: "tool", id: "c1", name: "find_order", args: { order: "A-1001" }, call: async () => (lookups++, "shipped on Tuesday") },
  { kind: "text", text: "It shipped " },
  { kind: "text", text: "on Tuesday." },
];
const ids = { threadId: "t1", runId: "r1" };

const collect = async (entries: AsyncIterable<Entry>, stopAt = Infinity): Promise<Entry[]> => {
  const got: Entry[] = [];
  let buffer = "";
  for await (const entry of entries) {
    const read = readFrames(buffer + frame(entry)); // server writes a frame, client reads it
    buffer = read.rest;
    got.push(...read.entries);
    if (entry.id >= stopAt) break; // the connection drops here
  }
  return got;
};

section("MODEL: one invented support question answered by a run of 4 steps");

const log = new RunLog();
const running = record(run(ids, steps), log);
const first = await collect(log.after(0), 4);
const byThen = lookups;
await running;
const second = await collect(log.after(first.at(-1)?.id ?? 0));
const all = [...first, ...second];

section("[1/3] The screen reads, loses its connection and reads again");
table(
  ["connection", "event ids", "tool calls made so far"],
  [
    ["first", `1 to ${first.length}`, byThen],
    ["second", `${first.length + 1} to ${all.length}`, lookups],
  ],
);

section("[2/3] What arrived");
table(["id", "type"], all.map((e) => [e.id, e.event.type]));

const events = async (source: AsyncIterable<AgentEvent>): Promise<AgentEvent[]> => {
  const got: AgentEvent[] = [];
  for await (const event of source) got.push(event);
  return got;
};
const broken: Step[] = [
  { kind: "text", text: "Checking. " },
  { kind: "tool", id: "c2", name: "find_order", args: {}, call: async () => Promise.reject(new Error("db password rejected for user app")) },
];
const stop = new AbortController();
const stopped: Step[] = [
  { kind: "text", text: "Working" },
  { kind: "tool", id: "c3", name: "slow", args: {}, call: async () => (stop.abort(), "done") },
  { kind: "text", text: " never sent" },
];
const failed = await events(run(ids, broken));
const cancelled = await events(run(ids, stopped, stop.signal));
const asked = await events(run(ids, [{ kind: "ask", interrupt: { id: "i1", reason: "confirmation", message: "Refund $40?" } }]));

section("[3/3] How other runs end");
table(
  ["run", "last event", "order problems"],
  [
    ["a tool throws", JSON.stringify(failed.at(-1)), problems(failed).length],
    ["the user stops it", JSON.stringify(cancelled.at(-1)), problems(cancelled).length],
  ],
);
console.log(`approval needed: ${JSON.stringify(asked.at(-1))}`);

result([
  `The screen received ${all.length} events over 2 connections and the tool ran ${lookups} time.`,
  `Order problems in the replayed stream: ${problems(all.map((e) => e.event)).length}.`,
]);
