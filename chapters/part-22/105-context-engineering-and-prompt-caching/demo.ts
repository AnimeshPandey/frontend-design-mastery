import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { BUDGET, CLEARING, LAYOUTS, PACKING, PRICE, SYSTEM, TOOLS, agent, agentRuns, conversations, histories, layout, packing } from "./context-engineering-and-prompt-caching.js";

section(`MODEL: a support copilot with ${TOOLS.toLocaleString("en-US")} tokens of tools and a ${SYSTEM.toLocaleString("en-US")}-token system prompt; input $${PRICE.input} per million tokens, cache writes 1.25x (5 minutes) or 2x (1 hour), cache reads 0.1x`);

section("[1/3] 2,000 conversations of 4-20 turns; 15% of gaps between turns last 6-40 minutes");
const convs = conversations(mulberry32(105), 2_000);
const ls = LAYOUTS.map((how) => ({ how, ...layout(mulberry32(1050), convs, how) }));
table(
  ["prompt layout", "prompt tokens read from cache", "input cost per 1,000 conversations", "time to first token, median", "95th percentile"],
  ls.map((l) => [l.how, `${(l.readShare * 100).toFixed(1)}%`, `$${l.dollarsPer1000.toFixed(0)}`, `${(l.p50 / 1000).toFixed(2)} s`, `${(l.p95 / 1000).toFixed(2)} s`]),
);

section(`[2/3] 500 questions over a history of 80 messages, tool results and documents; each needs 3 of them; budget ${BUDGET.toLocaleString("en-US")} tokens`);
const hs = histories(mulberry32(1051), 500);
const ps = PACKING.map((how) => ({ how, ...packing(hs, how) }));
table(
  ["what goes into the context", "answered correctly", "tokens sent per question", "input cost per 1,000 questions"],
  ps.map((p) => [p.how, `${(p.correct * 100).toFixed(1)}%`, Math.round(p.tokens).toLocaleString("en-US"), `$${p.dollarsPer1000.toFixed(0)}`]),
);

section("[3/3] 300 agent runs of 60 steps; 30% of tool results are 4,000-15,000 tokens; a breakpoint after the system prompt and one at the end");
const runs = agentRuns(mulberry32(1052), 300);
const cs = CLEARING.map((how) => ({ how, ...agent(runs, how) }));
table(
  ["old tool results", "input cost per run", "prompt tokens read from cache", "largest prompt", "compactions per run"],
  cs.map((c) => [c.how, `$${c.dollars.toFixed(2)}`, `${(c.readShare * 100).toFixed(1)}%`, c.peak.toLocaleString("en-US"), c.compactions.toFixed(2)]),
);

result([
  `the current time at the top of the system prompt read nothing from the cache and cost $${ls[1]!.dollarsPer1000.toFixed(0)} per 1,000 conversations, more than $${ls[0]!.dollarsPer1000.toFixed(0)} with no caching; a stable prefix read ${(ls[3]!.readShare * 100).toFixed(1)}% at $${ls[3]!.dollarsPer1000.toFixed(0)}, and a 1-hour cache ${(ls[4]!.readShare * 100).toFixed(1)}% at $${ls[4]!.dollarsPer1000.toFixed(0)} with a 95th-percentile first token at ${(ls[4]!.p95 / 1000).toFixed(2)} s instead of ${(ls[0]!.p95 / 1000).toFixed(2)} s`,
  `sending all ${Math.round(ps[0]!.tokens).toLocaleString("en-US")} tokens answered ${(ps[0]!.correct * 100).toFixed(1)}% correctly; newest first answered ${(ps[1]!.correct * 100).toFixed(1)}%, most relevant first ${(ps[2]!.correct * 100).toFixed(1)}%, and summaries for the rest ${(ps[3]!.correct * 100).toFixed(1)}% at $${ps[3]!.dollarsPer1000.toFixed(0)} per 1,000 questions instead of $${ps[0]!.dollarsPer1000.toFixed(0)}`,
  `clearing old tool results at every step changed the prefix every step, read ${(cs[1]!.readShare * 100).toFixed(1)}% from the cache and cost $${cs[1]!.dollars.toFixed(2)} a run, more than keeping everything at $${cs[0]!.dollars.toFixed(2)}; clearing in batches past 100,000 tokens read ${(cs[2]!.readShare * 100).toFixed(1)}%, cost $${cs[2]!.dollars.toFixed(2)} and never compacted`,
]);
