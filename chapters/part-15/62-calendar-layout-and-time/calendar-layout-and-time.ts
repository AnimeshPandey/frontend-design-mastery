import type { Rng } from "../../../lib/rng.js";

/** Minutes since local midnight; `end` is exclusive. */
export type Ev = { id: number; start: number; end: number };
export type Placed = { id: number; col: number; cols: number };

/** Events that overlap, directly or through a chain, form one cluster that shares a width. */
function clusters(events: Ev[]): Ev[][] {
  const sorted = [...events].sort((a, b) => a.start - b.start || b.end - a.end);
  const out: Ev[][] = [];
  let end = -Infinity;
  for (const e of sorted) {
    if (e.start >= end) out.push([]);
    out.at(-1)!.push(e);
    end = Math.max(end, e.end);
  }
  return out;
}

/** Each event takes the first column that is free when it starts. */
export function layoutGreedy(events: Ev[]): Placed[] {
  const out: Placed[] = [];
  for (const group of clusters(events)) {
    const colEnds: number[] = [];
    const placed = group.map((e) => {
      let col = colEnds.findIndex((end) => end <= e.start);
      if (col < 0) col = colEnds.push(e.end) - 1;
      else colEnds[col] = e.end;
      return { id: e.id, col, cols: 0 };
    });
    for (const p of placed) p.cols = colEnds.length;
    out.push(...placed);
  }
  return out.sort((a, b) => a.id - b.id);
}

/** Baseline: every event in a cluster gets its own column. */
export function layoutNaive(events: Ev[]): Placed[] {
  return clusters(events)
    .flatMap((group) => group.map((e, col) => ({ id: e.id, col, cols: group.length })))
    .sort((a, b) => a.id - b.id);
}

export function maxOverlap(events: Ev[]): number {
  const edges = events.flatMap((e) => [[e.start, 1], [e.end, -1]] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let now = 0;
  let most = 0;
  for (const [, d] of edges) most = Math.max(most, (now += d));
  return most;
}

export function randomDay(rng: Rng, n: number): Ev[] {
  return Array.from({ length: n }, (_, id) => {
    const start = 8 * 60 + 15 * rng.int(0, 39);
    return { id, start, end: start + 15 * rng.int(1, 8) };
  });
}

export const DAY_MS = 86_400_000;
export type Local = { y: number; m: number; d: number; hh: number; mm: number };

export const daysFromCivil = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / DAY_MS;

/** Inverse of daysFromCivil (Howard Hinnant's civil_from_days). */
export function civilFromDays(days: number): [number, number, number] {
  const z = days + 719_468;
  const era = Math.floor(z / 146_097);
  const doe = z - era * 146_097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36_524) - Math.floor(doe / 146_096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return [yoe + era * 400 + (m <= 2 ? 1 : 0), m, d];
}

export const weekday = (days: number) => (((days + 4) % 7) + 7) % 7;
const nthSunday = (y: number, m: number, n: number) => {
  const first = daysFromCivil(y, m, 1);
  return first + ((7 - weekday(first)) % 7) + 7 * (n - 1);
};
const lastSunday = (y: number, m: number) => {
  const last = daysFromCivil(y, m + 1, 1) - 1;
  return last - weekday(last);
};

/** Offsets in minutes east of UTC; DST is [dstStart, dstEnd) in UTC milliseconds. */
export type Zone = { name: string; std: number; dst: number; dstStart: (y: number) => number; dstEnd: (y: number) => number };

export const NEW_YORK: Zone = {
  name: "America/New_York",
  std: -300,
  dst: -240,
  dstStart: (y) => nthSunday(y, 3, 2) * DAY_MS + 7 * 3_600_000,
  dstEnd: (y) => nthSunday(y, 11, 1) * DAY_MS + 6 * 3_600_000,
};
export const LONDON: Zone = {
  name: "Europe/London",
  std: 0,
  dst: 60,
  dstStart: (y) => lastSunday(y, 3) * DAY_MS + 3_600_000,
  dstEnd: (y) => lastSunday(y, 10) * DAY_MS + 3_600_000,
};
export const UTC: Zone = { name: "UTC", std: 0, dst: 0, dstStart: () => 0, dstEnd: () => 0 };

export function offset(zone: Zone, utc: number): number {
  const y = civilFromDays(Math.floor(utc / DAY_MS))[0];
  return utc >= zone.dstStart(y) && utc < zone.dstEnd(y) ? zone.dst : zone.std;
}

export function toLocal(utc: number, zone: Zone): Local {
  const local = utc + offset(zone, utc) * 60_000;
  const days = Math.floor(local / DAY_MS);
  const [y, m, d] = civilFromDays(days);
  const minutes = Math.round((local - days * DAY_MS) / 60_000);
  return { y, m, d, hh: Math.floor(minutes / 60), mm: minutes % 60 };
}

/** Ambiguous times take the earlier instant; times skipped by a DST jump move forward by the gap. */
export function fromLocal(l: Local, zone: Zone): number {
  const wall = Date.UTC(l.y, l.m - 1, l.d, l.hh, l.mm);
  const asDst = wall - zone.dst * 60_000;
  if (offset(zone, asDst) === zone.dst) return asDst;
  return wall - zone.std * 60_000;
}

export const fmt = (l: Local) =>
  `${l.y}-${String(l.m).padStart(2, "0")}-${String(l.d).padStart(2, "0")} ${String(l.hh).padStart(2, "0")}:${String(l.mm).padStart(2, "0")}`;

/** A daily event stored as one UTC instant plus multiples of 24 hours. */
export function dailyAsUtc(start: Local, zone: Zone, count: number): number[] {
  const first = fromLocal(start, zone);
  return Array.from({ length: count }, (_, k) => first + k * DAY_MS);
}

/** A daily event stored as a local wall time in a named zone, expanded day by day. */
export function dailyInZone(start: Local, zone: Zone, count: number): number[] {
  const day0 = daysFromCivil(start.y, start.m, start.d);
  return Array.from({ length: count }, (_, k) => {
    const [y, m, d] = civilFromDays(day0 + k);
    return fromLocal({ y, m, d, hh: start.hh, mm: start.mm }, zone);
  });
}

export type Rule = { start: Local; zone: Zone; freq: "DAILY" | "WEEKLY"; interval?: number; byDay?: number[]; count?: number; until?: number };
export type Exceptions = { exdates?: string[]; moved?: Record<string, Local> };

const dateKey = (days: number) => {
  const [y, m, d] = civilFromDays(days);
  return fmt({ y, m, d, hh: 0, mm: 0 }).slice(0, 10);
};

/** COUNT limits generated instances before EXDATE removes any, as in RFC 5545. */
export function expandRule(rule: Rule, ex: Exceptions = {}): number[] {
  const interval = rule.interval ?? 1;
  const day0 = daysFromCivil(rule.start.y, rule.start.m, rule.start.d);
  const at = (days: number) => {
    const [y, m, d] = civilFromDays(days);
    return fromLocal({ y, m, d, hh: rule.start.hh, mm: rule.start.mm }, rule.zone);
  };
  const days: number[] = [];
  const room = () => days.length < (rule.count ?? Infinity);
  const inRange = (d: number) => rule.until === undefined || at(d) <= rule.until;
  if (rule.freq === "DAILY") {
    for (let d = day0; room() && inRange(d); d += interval) days.push(d);
  } else {
    const byDay = [...(rule.byDay ?? [weekday(day0)])].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
    const monday = day0 - ((weekday(day0) + 6) % 7);
    outer: for (let w = monday; ; w += 7 * interval) {
      for (const wd of byDay) {
        const d = w + ((wd + 6) % 7);
        if (d < day0) continue;
        if (!room() || !inRange(d)) break outer;
        days.push(d);
      }
    }
  }
  const skip = new Set(ex.exdates ?? []);
  return days
    .filter((d) => !skip.has(dateKey(d)))
    .map((d) => (ex.moved?.[dateKey(d)] ? fromLocal(ex.moved[dateKey(d)]!, rule.zone) : at(d)))
    .sort((a, b) => a - b);
}

export type CalendarEvent = { allDay: true; date: string; days: number } | { allDay: false; start: number; end: number };

/** All-day events are floating dates; timed events land on the viewer's local dates, end exclusive. */
export function daysOccupied(e: CalendarEvent, zone: Zone): string[] {
  if (e.allDay) {
    const [y, m, d] = e.date.split("-").map(Number) as [number, number, number];
    const first = daysFromCivil(y, m, d);
    return Array.from({ length: e.days }, (_, k) => dateKey(first + k));
  }
  const day = (t: number) => {
    const l = toLocal(t, zone);
    return daysFromCivil(l.y, l.m, l.d);
  };
  const [a, b] = [day(e.start), day(Math.max(e.start, e.end - 1))];
  return Array.from({ length: b - a + 1 }, (_, k) => dateKey(a + k));
}


/** The same zone on standard time all year from `year` on. */
export function stopDst(zone: Zone, year: number): Zone {
  return { ...zone, dstStart: (y) => (y >= year ? 0 : zone.dstStart(y)), dstEnd: (y) => (y >= year ? 0 : zone.dstEnd(y)) };
}

// tzdata 2026f shipped 5 days before Cuba's 1 November 2026 change.
export const NOTICE_DAYS = 5;

// ahead: days of UTC rows written in advance; 0 means expanded on the day.
export const STORAGE = [
  { how: "UTC instants for two years, written at creation", ahead: 730, rewrite: false, lagDays: 0 },
  { how: "UTC instants 90 days ahead, extended nightly", ahead: 90, rewrite: false, lagDays: 0 },
  { how: "UTC instants for two years, rewritten on the update", ahead: 730, rewrite: true, lagDays: 0 },
  { how: "rule + zone, expanded on read", ahead: 0, rewrite: false, lagDays: 0 },
  { how: "rule + zone, tzdata deployed 30 days late", ahead: 0, rewrite: false, lagDays: 30 },
] as const;
export type Storage = (typeof STORAGE)[number];

/** A daily series whose zone rules change; servers get the new tzdata on day `update`. */
export function ruleChange(start: Local, count: number, before: Zone, after: Zone, update: number, s: Storage) {
  const day0 = daysFromCivil(start.y, start.m, start.d);
  const known = update + s.lagDays;
  let rewritten = 0;
  let wrong = 0;
  for (let day = day0; day < day0 + count; day++) {
    const [y, m, d] = civilFromDays(day);
    const wall = { y, m, d, hh: start.hh, mm: start.mm };
    const moved = fromLocal(wall, before) !== fromLocal(wall, after);
    if (!moved || Math.max(day0, day - s.ahead) >= known) continue;
    if (s.rewrite && day >= known) rewritten++;
    else wrong++;
  }
  return { rewritten, wrong };
}
