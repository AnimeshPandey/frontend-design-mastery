import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { createFormStore, interleavings } from "./forms-and-validation.js";

const FIELDS = 200;
const names = Array.from({ length: FIELDS }, (_, i) => `field${i}`);
const perKeystroke = (mode: "form-level" | "field-subscriptions") => {
  const form = createFormStore(names, mode);
  form.setValue("field7", "a");
  return form.totalRenders();
};
const formLevel = perKeystroke("form-level");
const subscribed = perKeystroke("field-subscriptions");

const RUNS = 10_000;
const naive = interleavings(mulberry32(42), RUNS, "none");
const guarded = interleavings(mulberry32(42), RUNS, "latest");
const debounced = interleavings(mulberry32(42), RUNS, "latest", 200);

section(`MODEL: a ${FIELDS}-field form, and an async "username available?" check while "username" is typed, one letter every 50 ms`);
section("[1/3] Field renders per keystroke");
table(
  ["state shape", "renders"],
  [
    ["one form-level state object", formLevel],
    ["per-field subscriptions", subscribed],
  ],
);
section(`[2/3] Async validation over ${RUNS.toLocaleString("en-US")} seeded interleavings (latency 10-400 ms)`);
table(
  ["strategy", "stale results shown", "requests per word"],
  [
    ["last response wins", naive.stale, naive.requestsPerRun],
    ["only the current input's response", guarded.stale, guarded.requestsPerRun],
    ["guard + 200 ms debounce", debounced.stale, debounced.requestsPerRun],
  ],
);
section("[3/3] What the numbers mean");
section("  Render cost follows who subscribes; validation correctness follows which response you accept.");
result([
  `${FIELDS}-field form: ${formLevel} renders per keystroke with form-level state, ${subscribed} with field subscriptions.`,
  `async validation: last-wins shows a stale result in ${naive.stale} of ${RUNS} runs; guarded ${guarded.stale}.`,
]);
