import { result, section, table } from "../../../lib/demo-format.js";
import { createNaiveBudget, createTokenBudgetThatHolds, type Budget } from "./token-budget-that-holds.js";

const LIMIT = 100_000;
const CALLS = 300;
const PER_SECOND = 5;
const TAKES = 10; // seconds a call runs
const MAX_OUTPUT = 1000;

/** Invented traffic, the same on every run. */
function traffic() {
  let seed = 7;
  const next = (from: number, to: number) => {
    seed = (seed * 48271) % 2147483647;
    return from + (seed % (to - from + 1));
  };
  return Array.from({ length: CALLS }, (_, i) => {
    const input = next(500, 1500);
    return {
      id: `c${i}`,
      at: Math.floor(i / PER_SECOND),
      worst: input + MAX_OUTPUT,
      used: input + next(100, 900),
      fails: i % 17 === 3, // refused by the provider, no tokens used
      lost: i % 25 === 7, // the server dies before it can report
    };
  });
}

function run(budget: Budget) {
  const calls = traffic();
  const running: typeof calls = [];
  let started = 0;
  let billed = 0;
  const end = Math.floor((CALLS - 1) / PER_SECOND) + TAKES;
  for (let now = 0; now <= end; now++) {
    for (const call of running.filter((c) => c.at + TAKES === now)) {
      if (call.fails) budget.cancel(call.id);
      else {
        billed += call.used;
        if (!call.lost) budget.finish(call.id, call.used);
      }
    }
    for (const call of calls.filter((c) => c.at === now)) {
      if (!budget.start(call.id, call.worst, now)) continue;
      started++;
      running.push(call);
    }
  }
  const held = budget.held(end + 1); // applies expiry, so read it first
  return { started, billed, counted: budget.spent(), held };
}

const designs: Array<[string, Budget]> = [
  ["check, call, then record", createNaiveBudget(LIMIT)],
  ["hold, never expires", createTokenBudgetThatHolds(LIMIT, { holdSeconds: Infinity, onExpiry: "release" })],
  ["hold 30 s, then release", createTokenBudgetThatHolds(LIMIT, { holdSeconds: 30, onExpiry: "release" })],
  ["hold 30 s, then charge", createTokenBudgetThatHolds(LIMIT, { holdSeconds: 30, onExpiry: "charge" })],
  ["hold 5 s, shorter than a call", createTokenBudgetThatHolds(LIMIT, { holdSeconds: 5, onExpiry: "release" })],
];

section(`${CALLS} calls, ${PER_SECOND} a second, each running ${TAKES} s, against a limit of ${LIMIT} tokens`);
const rows = designs.map(([name, budget]) => ({ name, ...run(budget) }));
table(
  ["design", "started", "billed", "counted", "still held"],
  rows.map((r) => [r.name, r.started, r.billed, r.counted, r.held]),
);

const [naive, forever, release, charge, short] = rows as [(typeof rows)[0], (typeof rows)[0], (typeof rows)[0], (typeof rows)[0], (typeof rows)[0]];
result([
  `Check then record bills ${naive.billed} tokens against ${LIMIT}. Holding the worst case bills ${forever.billed}.`,
  `A hold that never expires leaves ${forever.held} tokens stuck. Releasing after 30 s bills ${release.billed} and counts ${release.counted}.`,
  `Charging an unreported hold counts ${charge.counted} for ${charge.billed} billed. A 5 s hold bills ${short.billed}.`,
]);
