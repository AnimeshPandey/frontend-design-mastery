import { result, section, table } from "../../../lib/demo-format.js";
import {
  createEffectModel,
  createLeakyEffectModel,
  reconcileList,
  chatEffectRun,
  chatSession,
  EFFECT_DEPS,
} from "./react-keys-lists-effects.js";
import { mulberry32 } from "../../../lib/rng.js";

const prev = [
  { id: "a", label: "A" },
  { id: "b", label: "B" },
  { id: "c", label: "C" },
];
const next = [
  { id: "c", label: "C" },
  { id: "b", label: "B" },
  { id: "a", label: "A" },
];
const drafts = ["draft-a", "draft-b", "draft-c"];

const bad = reconcileList(prev, next, drafts, "index");
const good = reconcileList(prev, next, drafts, "stable");

const leak = createLeakyEffectModel();
for (let i = 0; i < 5; i++) leak.run([i]);
const clean = createEffectModel();
for (let i = 0; i < 5; i++) clean.run([i]);
const cleanAfterRuns = clean.listenerCount();
clean.unmount();

section("SIMULATION: index keys swap state; effect cleanup vs leak");
section("[1/3] List identity");
table(
  ["mode", "swaps", "rowA state"],
  [
    ["index keys", bad.swaps, bad.stateByRowId.a ?? ""],
    ["stable ids", good.swaps, good.stateByRowId.a ?? ""],
  ],
);
section("[2/3] Effects");
table(
  ["effect", "listeners after 5 runs", "after unmount"],
  [
    ["leaky (no cleanup)", leak.listenerCount(), leak.listenerCount()],
    ["cleanup model", cleanAfterRuns, clean.listenerCount()],
  ],
);
const chat = chatSession(mulberry32(30), 2000);
const switches = chat.screen.filter((r, i) => i > 0 && r !== chat.screen[i - 1]).length;
const onScreen = chat.emits.reduce((n, rs, i) => n + rs.filter((r) => r === chat.screen[i]).length, 0);
section(`[3/3] A chat room effect over ${chat.screen.length} renders and ${switches} room switches (${onScreen} messages for the room on screen)`);
const deps = EFFECT_DEPS.map((x) => ({ how: x.how, ...chatEffectRun(chat, x) }));
table(
  ["effect dependencies", "connections opened", "sockets open at the end", "messages shown in the wrong room or twice", "messages missed"],
  deps.map((r) => [r.how, String(r.opened), String(r.openAtEnd), String(r.wrong), String(r.missed)]),
);
result([
  `index swaps ${bad.swaps}; stable swaps ${good.swaps}; leak listeners ${leak.listenerCount()}; clean after unmount ${clean.listenerCount()}.`,
  "Bad keys swap drafts; missing effect cleanup grows listeners.",
  `${switches} room switches: an object dependency opened ${deps[0]!.opened} connections; [] missed ${deps[1]!.missed} of ${onScreen} messages; [roomId] without cleanup left ${deps[2]!.openAtEnd} sockets and ${deps[2]!.wrong} misplaced messages; with cleanup ${deps[3]!.opened} connections and none misplaced.`,
]);
