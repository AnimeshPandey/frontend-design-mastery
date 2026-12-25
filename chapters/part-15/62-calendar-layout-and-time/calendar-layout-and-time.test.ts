import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import {
  LONDON,
  NEW_YORK,
  STORAGE,
  civilFromDays,
  daysFromCivil,
  fmt,
  fromLocal,
  layoutGreedy,
  layoutNaive,
  maxOverlap,
  randomDay,
  ruleChange,
  stopDst,
  toLocal,
  type Ev,
  type Zone,
} from "./calendar-layout-and-time.js";

describe("day-view layout", () => {
  it("reuses a column once its event has ended and shares a width per cluster", () => {
    const events: Ev[] = [
      { id: 0, start: 540, end: 600 },
      { id: 1, start: 540, end: 570 },
      { id: 2, start: 570, end: 630 },
      { id: 3, start: 700, end: 720 },
    ];
    expect(layoutGreedy(events)).toEqual([
      { id: 0, col: 0, cols: 2 },
      { id: 1, col: 1, cols: 2 },
      { id: 2, col: 1, cols: 2 },
      { id: 3, col: 0, cols: 1 },
    ]);
    expect(layoutNaive(events).map((p) => p.cols)).toEqual([3, 3, 3, 1]);
  });

  it("property: greedy uses exactly the maximum overlap of each cluster and never stacks overlapping events", () => {
    for (let seed = 0; seed < 100; seed++) {
      const events = randomDay(mulberry32(seed), 60);
      const placed = layoutGreedy(events);
      const bad = events.some((a) => events.some((b) => a.id < b.id && a.start < b.end && b.start < a.end && placed[a.id]!.col === placed[b.id]!.col));
      if (bad || Math.max(...placed.map((p) => p.cols)) !== maxOverlap(events)) throw new Error(`seed ${seed} packs badly`);
    }
  });
});

describe("civil time and zones", () => {
  it("property: civil dates from 1900 to 2200 round-trip through day numbers", () => {
    for (let days = daysFromCivil(1900, 1, 1); days < daysFromCivil(2200, 1, 1); days += 97) {
      const [y, m, d] = civilFromDays(days);
      if (daysFromCivil(y, m, d) !== days) throw new Error(`day ${days} does not round-trip`);
    }
  });

  it("property: the hand-written zone rules agree with Intl for every hour of 2026", { timeout: 20_000 }, () => {
    for (const zone of [NEW_YORK, LONDON] as Zone[]) {
      const f = new Intl.DateTimeFormat("en-CA", { timeZone: zone.name, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
      for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2027, 0, 1); t += 3_600_000) {
        const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, x.value]));
        if (`${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}` !== fmt(toLocal(t, zone))) throw new Error(`${zone.name} disagrees at ${t}`);
      }
    }
  });

  it("moves times skipped in spring forward and picks the earlier of repeated autumn times", () => {
    expect(fmt(toLocal(fromLocal({ y: 2026, m: 3, d: 8, hh: 2, mm: 30 }, NEW_YORK), NEW_YORK))).toBe("2026-03-08 03:30");
    expect(fromLocal({ y: 2026, m: 11, d: 1, hh: 1, mm: 30 }, NEW_YORK)).toBe(Date.UTC(2026, 10, 1, 5, 30));
  });
});

describe("ruleChange", () => {
  it("counts occurrences an hour early and rows rewritten when New York stops summer time", () => {
    const start = { y: 2027, m: 3, d: 1, hh: 9, mm: 0 };
    const after = stopDst(NEW_YORK, 2027);
    const run = (update: number) => STORAGE.map((s) => ruleChange(start, 150, NEW_YORK, after, update, s));
    expect(run(daysFromCivil(2027, 3, 9))).toEqual([
      { rewritten: 0, wrong: 137 },
      { rewritten: 0, wrong: 85 },
      { rewritten: 137, wrong: 0 },
      { rewritten: 0, wrong: 0 },
      { rewritten: 0, wrong: 25 },
    ]);
    expect(run(daysFromCivil(2027, 3, 20))).toEqual([
      { rewritten: 0, wrong: 137 },
      { rewritten: 0, wrong: 96 },
      { rewritten: 131, wrong: 6 },
      { rewritten: 0, wrong: 6 },
      { rewritten: 0, wrong: 36 },
    ]);
  });
});
