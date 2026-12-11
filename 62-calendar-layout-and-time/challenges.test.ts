import { describe, expect, it } from "vitest";
import { LONDON, NEW_YORK, fmt, fromLocal, toLocal } from "./calendar-layout-and-time.js";

describe("Challenge 1 — RRULE-subset expansion with exceptions", () => {
  it("expands DAILY and WEEKLY rules in local time, with COUNT, UNTIL, BYDAY, EXDATE and moved instances", async () => {
    // @ts-expect-error challenge
    const { expandRule } = await import("./calendar-layout-and-time.js");
    const ny = (ts: number[]) => ts.map((t) => fmt(toLocal(t, NEW_YORK)));
    const weekly = expandRule(
      { start: { y: 2026, m: 3, d: 2, hh: 10, mm: 0 }, zone: NEW_YORK, freq: "WEEKLY", interval: 2, byDay: [1, 3], count: 6 },
      { exdates: ["2026-03-18"], moved: { "2026-03-30": { y: 2026, m: 3, d: 31, hh: 15, mm: 0 } } },
    );
    expect(ny(weekly)).toEqual(["2026-03-02 10:00", "2026-03-04 10:00", "2026-03-16 10:00", "2026-03-31 15:00", "2026-04-01 10:00"]);
    expect([weekly[0], weekly[2]]).toEqual([Date.UTC(2026, 2, 2, 15), Date.UTC(2026, 2, 16, 14)]);

    const daily = expandRule({
      start: { y: 2026, m: 10, d: 20, hh: 9, mm: 0 },
      zone: LONDON,
      freq: "DAILY",
      interval: 3,
      until: fromLocal({ y: 2026, m: 11, d: 1, hh: 9, mm: 0 }, LONDON),
    });
    expect(daily.map((t: number) => fmt(toLocal(t, LONDON)))).toEqual(["2026-10-20 09:00", "2026-10-23 09:00", "2026-10-26 09:00", "2026-10-29 09:00", "2026-11-01 09:00"]);
    expect([daily[0], daily[2]]).toEqual([Date.UTC(2026, 9, 20, 8), Date.UTC(2026, 9, 26, 9)]);

    const midweek = expandRule({ start: { y: 2026, m: 3, d: 4, hh: 8, mm: 30 }, zone: NEW_YORK, freq: "WEEKLY", byDay: [1, 3], count: 3 });
    expect(ny(midweek)).toEqual(["2026-03-04 08:30", "2026-03-09 08:30", "2026-03-11 08:30"]);
  });
});

describe("Challenge 2 — all-day versus timed events across zones", () => {
  it("keeps all-day events on their date everywhere and places timed events by the viewer's zone", async () => {
    // @ts-expect-error challenge
    const { daysOccupied } = await import("./calendar-layout-and-time.js");
    const holiday = { allDay: true, date: "2026-03-10", days: 1 };
    expect([daysOccupied(holiday, NEW_YORK), daysOccupied(holiday, LONDON)]).toEqual([["2026-03-10"], ["2026-03-10"]]);
    expect(daysOccupied({ allDay: true, date: "2026-03-30", days: 2 }, LONDON)).toEqual(["2026-03-30", "2026-03-31"]);

    const late = fromLocal({ y: 2026, m: 3, d: 10, hh: 22, mm: 0 }, NEW_YORK);
    const call = { allDay: false, start: late, end: late + 90 * 60_000 };
    expect([daysOccupied(call, NEW_YORK), daysOccupied(call, LONDON)]).toEqual([["2026-03-10"], ["2026-03-11"]]);

    const toMidnight = { allDay: false, start: fromLocal({ y: 2026, m: 3, d: 10, hh: 23, mm: 0 }, NEW_YORK), end: fromLocal({ y: 2026, m: 3, d: 11, hh: 0, mm: 0 }, NEW_YORK) };
    expect(daysOccupied(toMidnight, NEW_YORK)).toEqual(["2026-03-10"]);

    const overnight = { allDay: false, start: fromLocal({ y: 2026, m: 6, d: 1, hh: 20, mm: 0 }, NEW_YORK), end: fromLocal({ y: 2026, m: 6, d: 2, hh: 2, mm: 0 }, NEW_YORK) };
    expect(daysOccupied(overnight, NEW_YORK)).toEqual(["2026-06-01", "2026-06-02"]);
  });
});
