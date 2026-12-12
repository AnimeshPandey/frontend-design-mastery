import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { type Ev, FAMILIES, agentRun, apply, bespoke, familyOf, restreamHistory, run, snapshotHistory } from "./ag-ui-event-protocol.js";

const events = agentRun(mulberry32(88));
section(`MODEL: one agent run as ${events.length} AG-UI events: a plan in shared state, a message that opens a search tool call halfway through, the tool result, and an answer`);

section("[1/3] The run, by event family");
const count = (f: string) => events.filter((e) => familyOf(e.type) === f).length;
table(
  ["family", "event types in AG-UI 1.0", "events in this run"],
  Object.keys(FAMILIES).map((f) => [f, FAMILIES[f]!.length, count(f)]),
);
const ok = run(events);
const call = ok.toolCalls[0]!;
table(
  ["after the run", "value"],
  [
    ["status", ok.status],
    ["messages (assistant, tool, assistant)", ok.messages.map((m) => `${m.role} ${m.content.length} chars`).join(", ")],
    ["tool call", `${call.name}(${call.args}) in message ${call.parentMessageId}`],
    ["shared state", JSON.stringify(ok.state)],
  ],
);

section("[2/3] The same streams through a hand-rolled reducer and an AG-UI reducer");
const misplaced = (b: ReturnType<typeof bespoke>) => b.bubbles.filter((x) => x.kind === `tool ${call.name}`).reduce((n, x) => n + x.text.length - call.args.length, 0);
const cut = events.findIndex((e) => e.type === "TEXT_MESSAGE_START" && e.messageId === "msg-3") + 6;
const failing: Ev[] = [...events.slice(0, cut), { type: "RUN_ERROR", message: "model overloaded" }];
const dropped = events.slice(0, cut);
const newer: Ev[] = [...events.slice(0, 3), { type: "TEXT_MESSAGE_TRANSLATION", messageId: "msg-1", locale: "fr" }, ...events.slice(3)];
const wrongType: Ev[] = events.map((e) => (e.type === "TEXT_MESSAGE_CONTENT" && e.messageId === "msg-3" ? { ...e, messageId: 3 } : e));
const delivered = (c: ReturnType<typeof run>) => c.messages.reduce((n, m) => n + m.content.length, 0);
const b1 = bespoke(events);
const rows: string[][] = [
  ["a tool call opens while the message is still streaming", `${misplaced(b1)} characters of the message land in the tool bubble`, `0 misplaced; arguments parse as JSON: ${String(JSON.parse(call.args).limit === 3)}`],
  ["RUN_ERROR arrives mid-message", `status stays "${bespoke(failing).status}": the spinner never stops`, `status "${run(failing).status}", keeping the ${delivered(run(failing))} characters delivered`],
  ["the connection drops before RUN_FINISHED", `status stays "${bespoke(dropped).status}"`, `status "${run(dropped).status}", never reported as success`],
  ["an event type from a newer version", `ignored silently`, `status "${run(newer).status}"; warning: ${run(newer).warnings[0]}`],
  ["messageId sent as a number", `rendered anyway as "${bespoke(wrongType).bubbles.at(-1)!.text.slice(0, 12)}..."`, `status "${run(wrongType).status}": ${run(wrongType).violation}`],
];
table(["situation", "hand-rolled reducer", "AG-UI reducer"], rows);

section("[3/3] The thread is reloaded and the producer restates its history");
const dupes = (evs: Ev[]) => {
  const c = evs.reduce(apply, run(events));
  return { chars: delivered(c) - delivered(ok), same: JSON.stringify(c.state) === JSON.stringify(ok.state), status: c.status };
};
const re = dupes(restreamHistory(ok, "run-2"));
const snap = dupes(snapshotHistory(ok, "run-2"));
const twice = dupes([...snapshotHistory(ok, "run-2"), ...snapshotHistory(ok, "run-3")]);
table(
  ["restated as", "duplicated characters", "state unchanged", "status"],
  [
    ["the old messages streamed again (START, CONTENT, END)", re.chars, String(re.same), re.status],
    ["MESSAGES_SNAPSHOT and STATE_SNAPSHOT", snap.chars, String(snap.same), snap.status],
    ["the snapshots sent twice", twice.chars, String(twice.same), twice.status],
  ],
);

result([
  `a hand-rolled reducer puts ${misplaced(b1)} characters of the answer into the tool bubble, spins forever after RUN_ERROR or a dropped connection, and renders a malformed messageId; the AG-UI reducer gets all ${events.length} events right, reports failed and truncated runs, drops an unknown event type with a warning, and rejects the malformed value.`,
  `restating history by streaming old messages again duplicates ${re.chars} characters, because a reopened message appends; MESSAGES_SNAPSHOT and STATE_SNAPSHOT reconcile by id and duplicate ${snap.chars}, even when sent twice.`,
]);
