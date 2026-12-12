import { fakeClock } from "../../../lib/clock.js";
import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { AUTOSAVE, autosave, debounce, throttle, typing } from "./debounce-throttle.js";

const events = 200;
const times: number[] = [];
for (let i = 0; i < events; i++) times.push(i * 10);

function countRaw(): number {
  return events;
}

function countDebounced(wait: number): number {
  let n = 0;
  const c = fakeClock(0);
  const d = debounce(() => {
    n++;
  }, wait, c);
  for (const t of times) {
    c.advance(t - c.now());
    d();
  }
  c.advance(wait);
  c.runAll();
  return n;
}

function countThrottled(wait: number): number {
  let n = 0;
  const c = fakeClock(0);
  const tfn = throttle(
    () => {
      n++;
    },
    wait,
    { leading: true, trailing: true },
    c,
  );
  for (const t of times) {
    c.advance(t - c.now());
    tfn();
  }
  c.advance(wait);
  c.runAll();
  return n;
}

const raw = countRaw();
const deb = countDebounced(300);
const thr = countThrottled(100);

section("SIMULATION: 200 key events, one every 10 ms for 2 s (search box)");
section("[1/3] Same keystream through three handlers");
table(
  ["handler", "calls"],
  [
    ["raw (every key)", raw],
    ["debounce 300 ms", deb],
    ["throttle 100 ms", thr],
  ],
);
section("[2/3] What changed");
section("  Debounce waited for a 300 ms pause; only the quiet end fired.");
section("  Throttle allowed about one call per 100 ms across the burst.");
section("[3/3] Autosaving a 5-minute draft: requests against keys lost if the tab crashes");
const keys = typing(mulberry32(1), 300_000);
const saves = AUTOSAVE.map((a) => ({ how: a.how, ...autosave(keys, a) }));
table(
  ["autosave", "saves", "keys lost at a crash (mean)", "keys lost at a crash (worst)"],
  saves.map((r) => [r.how, String(r.saves), String(r.meanLost), String(r.worstLost)]),
);
result([
  `raw ${raw} calls; debounce 300 ms → ${deb}; throttle 100 ms → ${thr}.`,
  "Same 200 key events. Debounce collapses the burst; throttle samples it.",
  `autosaving ${keys.length} keys: every keystroke ${saves[0]!.saves} saves; debounce 1 s ${saves[1]!.saves} saves but up to ${saves[1]!.worstLost} keys lost; debounce 3 s ${saves[2]!.saves} and ${saves[2]!.worstLost}; throttle 5 s ${saves[3]!.saves} saves and never more than ${saves[3]!.worstLost}.`,
]);
