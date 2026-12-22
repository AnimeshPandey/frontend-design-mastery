import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { LONDON, NEW_YORK, dailyAsUtc, dailyInZone, fmt, layoutGreedy, layoutNaive, maxOverlap, randomDay, toLocal } from "./calendar-layout-and-time.js";

const EVENTS = 200;
const DAYS = 365;
const events = randomDay(mulberry32(62), EVENTS);
const greedy = layoutGreedy(events);
const naive = layoutNaive(events);
const widest = (p: { cols: number }[]) => Math.max(...p.map((x) => x.cols));
const meanWidth = (p: { cols: number }[]) => (100 * p.reduce((a, x) => a + 1 / x.cols, 0)) / p.length;

const start = { y: 2026, m: 1, d: 5, hh: 9, mm: 0 };
const asUtc = dailyAsUtc(start, NEW_YORK, DAYS);
const inZone = dailyInZone(start, NEW_YORK, DAYS);
const offNine = (xs: number[]) => xs.filter((t) => toLocal(t, NEW_YORK).hh !== 9).length;
const londonMoves = inZone.filter((t) => toLocal(t, LONDON).hh !== 14).length;
const firstDrift = asUtc.find((t) => toLocal(t, NEW_YORK).hh !== 9)!;

section(`MODEL: a day view with ${EVENTS} events starting between 08:00 and 17:45; a daily 09:00 New York meeting from ${fmt(start).slice(0, 10)} for ${DAYS} days`);
section(`[1/2] Columns in the day view (most events overlapping at one moment: ${maxOverlap(events)})`);
table(
  ["layout", "columns in the widest cluster", "mean event width"],
  [
    ["one column per event in an overlapping cluster", widest(naive), `${meanWidth(naive).toFixed(1)}%`],
    ["greedy: first free column", widest(greedy), `${meanWidth(greedy).toFixed(1)}%`],
  ],
);
section("[2/2] The daily 09:00 meeting across two DST changes");
table(
  ["stored as", "occurrences not at 09:00 in New York"],
  [
    ["one UTC instant + 24 h each day", `${offNine(asUtc)} of ${DAYS}`],
    ["09:00 in America/New_York, expanded per day", `${offNine(inZone)} of ${DAYS}`],
  ],
);
section(`  First drift with UTC storage: ${fmt(toLocal(firstDrift, NEW_YORK))} New York, after the March change.`);
section(`  Stored with its zone, the meeting still moves for London attendees on ${londonMoves} days, when only one country is on summer time.`);
result([
  `${EVENTS} events: greedy packing uses ${widest(greedy)} columns, exactly the maximum overlap of ${maxOverlap(events)}; one column per event uses ${widest(naive)}.`,
  `daily 09:00 in New York: stored in UTC it drifts an hour on ${offNine(asUtc)} of ${DAYS} days, stored with its zone on ${offNine(inZone)}.`,
]);
