import { result, section, table } from "../../../lib/demo-format.js";
import { createDurableAgentRuns, memoryLog, type Event, type Reply, type Tool } from "./durable-agent-runs.js";

// The payment service: it remembers keys, so a repeated request does not pay twice.
const paid = new Map<string, number>();
let requests = 0;
let dieAfterPaying = true;

const tools: Record<string, Tool> = {
  find_order: { run: () => "order A-1001, 40 paid" },
  refund: {
    needsApproval: true,
    run: (args, key) => {
      requests++;
      if (!paid.has(key)) paid.set(key, Number(args.amount));
      if (dieAfterPaying) {
        dieAfterPaying = false;
        throw new Error("the process died before it could write the result");
      }
      return `refunded ${paid.get(key)}`;
    },
  },
};

// A model does not answer the same way twice. This one gets the amount wrong if asked again.
let asked = 0;
const proposals = new Set<string>();
const model = (history: Event[]): Reply => {
  asked++;
  const done = history.filter((event) => event.type === "finished").length;
  if (done === 0) return { tool: "find_order", args: { order: "A-1001" } };
  if (done === 1) {
    const amount = proposals.has("refund") ? 400 : 40;
    proposals.add("refund");
    return { tool: "refund", args: { amount } };
  }
  return { text: "I refunded 40." };
};

const events: Event[] = [{ type: "asked", text: "Refund order A-1001" }];
const log = memoryLog(events);
const worker = () => createDurableAgentRuns({ id: "run-7", log, model, tools });

section("MODEL: an invented refund agent, one worker process after another");
const rows: string[][] = [];
const first = worker().resume();
if (first.state === "waiting") rows.push(["first worker", `waits for a person: refund ${first.args.amount}`]);
const second = worker().resume();
if (second.state === "waiting") rows.push(["restart while waiting", `waits for a person: refund ${second.args.amount}`]);
worker().decide(2, true);
try {
  worker().resume();
} catch (error) {
  rows.push(["approved, then a crash", (error as Error).message]);
}
const last = worker().resume();
rows.push(["another worker resumes", last.state === "done" ? `done: ${last.text}` : last.state]);
table(["what happened", "result"], rows);

section("What the log saved");
result([
  `model calls: ${asked}`,
  `refund requests sent: ${requests}`,
  `refunds paid: ${paid.size} of ${[...paid.values()][0]}`,
  `events in the log: ${events.length}`,
]);
