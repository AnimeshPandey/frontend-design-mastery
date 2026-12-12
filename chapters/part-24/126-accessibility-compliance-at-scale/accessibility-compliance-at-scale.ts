import type { Rng } from "../../../lib/rng.js";

export const YEAR = 365;
export const RELEASE = 14;

export type Issue = { day: number; automatable: boolean; widget: boolean; blocking: boolean; auditFinds: boolean; checkRolls: number[] };

// 1,000 issues a year from 30 teams; 57% are the kind automated rules find (axe-core's average); half come from
// hand-built widgets; 20% block a task; a yearly audit finds 90%; a manual pass on changed flows finds 70% each release.
export function issues(rng: Rng, n: number): Issue[] {
  return Array.from({ length: n }, () => ({
    day: YEAR * rng.next(),
    automatable: rng.next() < 0.57,
    widget: rng.next() < 0.5,
    blocking: rng.next() < 0.2,
    auditFinds: rng.next() < 0.9,
    checkRolls: Array.from({ length: 6 }, () => rng.next()),
  }));
}

export const DETECT = [
  { how: "an external audit once a year", ci: false, components: false, manual: false },
  { how: "plus automated rules on every pull request", ci: true, components: false, manual: false },
  { how: "plus shared accessible components instead of hand-built widgets", ci: true, components: true, manual: false },
  { how: "plus a keyboard and screen reader pass on changed flows each release", ci: true, components: true, manual: true },
] as const;
export type Detect = (typeof DETECT)[number];

export function liveDays(i: Issue, p: Detect) {
  if (p.ci && i.automatable) return 0;
  const audit = YEAR - i.day + (i.auditFinds ? 0 : YEAR);
  if (!p.manual) return audit;
  const k = i.checkRolls.findIndex((r) => r < 0.7);
  const release = RELEASE - (i.day % RELEASE);
  return k < 0 ? audit : Math.min(audit, release + k * RELEASE);
}

// Shared components prevent 70% of the issues that hand-built widgets would add.
export function detect(is: Issue[], p: Detect) {
  let shipped = 0;
  let days = 0;
  let longBlocking = 0;
  for (const i of is) {
    if (p.components && i.widget && i.checkRolls[5]! < 0.7) continue;
    const d = liveDays(i, p);
    if (d > 0) shipped++;
    days += d;
    if (i.blocking && d > 30) longBlocking++;
  }
  return { shipped, avg: days / is.length, longBlocking };
}

export type Backlog = { blocking: boolean; serious: boolean; levelA: boolean; sessions: number; effort: number; age: number };

// 1,000 open issues: 15% block a task, 35% are serious; 60% fail a level A criterion; the flow they sit on sees
// 10 to 100,000 sessions a day (log-uniform); each takes 1-5 engineer-days.
export function backlog(rng: Rng, n: number): Backlog[] {
  return Array.from({ length: n }, () => {
    const r = rng.next();
    return { blocking: r < 0.15, serious: r >= 0.15 && r < 0.5, levelA: rng.next() < 0.6, sessions: 10 * 10_000 ** rng.next(), effort: 1 + Math.floor(5 * rng.next()), age: rng.next() };
  });
}

export const weight = (b: Backlog) => (b.blocking ? 10 : b.serious ? 3 : 1) * b.sessions;

export const TRIAGE = [
  { how: "oldest first", key: (b: Backlog) => -b.age },
  { how: "level A criteria before AA", key: (b: Backlog) => (b.levelA ? 1 : 0) + b.age / 10 },
  { how: "cheapest first, to close the most issues", key: (b: Backlog) => -b.effort + b.age / 10 },
  { how: "blocked tasks on the busiest flows first, per day of effort", key: (b: Backlog) => weight(b) / b.effort },
] as const;
export type Triage = (typeof TRIAGE)[number];

export const CAPACITY = 120;

export function triage(bs: Backlog[], p: Triage) {
  const order = [...bs].sort((a, b) => p.key(b) - p.key(a));
  let left = CAPACITY;
  const fixed = new Set<Backlog>();
  for (const b of order) {
    if (b.effort > left) continue;
    left -= b.effort;
    fixed.add(b);
  }
  const open = bs.filter((b) => !fixed.has(b));
  const total = bs.reduce((s, b) => s + weight(b), 0);
  return { fixed: fixed.size, blockedSessions: open.filter((b) => b.blocking).reduce((s, b) => s + b.sessions, 0), impactLeft: open.reduce((s, b) => s + weight(b), 0) / total };
}

export type Break = { day: number; automatable: boolean; reported: boolean; checkFinds: boolean };

// Two years of releases; each release breaks a criterion the report says is supported with chance 30%; 40% of such
// breaks are the kind automated rules see; customers report 30% of the rest 90 days later; a manual checklist finds 80%.
export function breaks(rng: Rng, years: number): Break[] {
  const out: Break[] = [];
  for (let day = 0; day < years * YEAR; day += RELEASE) {
    const broke = rng.next() < 0.3;
    const b = { day, automatable: rng.next() < 0.4, reported: rng.next() < 0.3, checkFinds: rng.next() < 0.8 };
    if (broke) out.push(b);
  }
  return out;
}

export const REPORT = [
  { how: "written once by a consultant", mode: "once" },
  { how: "reviewed once a year", mode: "yearly" },
  { how: "regenerated each release from automated results", mode: "auto" },
  { how: "regenerated each release from automated results and a manual checklist", mode: "full" },
] as const;
export type Report = (typeof REPORT)[number];

export function falseDays(b: Break, p: Report, end: number) {
  const customer = b.reported ? b.day + 90 : Infinity;
  let caught = customer;
  if (p.mode === "yearly") caught = Math.min(caught, (Math.floor(b.day / YEAR) + 1) * YEAR);
  if ((p.mode === "auto" || p.mode === "full") && b.automatable) caught = b.day;
  if (p.mode === "full" && !b.automatable) caught = Math.min(caught, b.day + (b.checkFinds ? 0 : RELEASE));
  return Math.min(caught, end) - b.day;
}

export function report(bs: Break[], p: Report, years: number) {
  const end = years * YEAR;
  const days = bs.map((b) => falseDays(b, p, end));
  return { falseDays: days.reduce((s, d) => s + d, 0) / years, onAnyDay: days.reduce((s, d) => s + d, 0) / end, longest: Math.max(0, ...days) };
}

function luminance(hex: string) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`not a hex color: ${hex}`);
  const h = m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join("") : m[1]!;
  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(h.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function checkContrast(fg: string, bg: string, text: { pt: number; bold: boolean } = { pt: 12, bold: false }) {
  const [a, b] = [luminance(fg), luminance(bg)];
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const large = text.pt >= 18 || (text.bold && text.pt >= 14);
  return { ratio, large, aa: ratio >= (large ? 3 : 4.5), aaa: ratio >= (large ? 4.5 : 7) };
}

type El = { id: string; tag: string; parent?: string; tabindex?: number; disabled?: boolean; hidden?: boolean; inert?: boolean; href?: string; type?: string; contenteditable?: boolean };

const CONTROLS = ["button", "input", "select", "textarea"];

export function tabOrder(els: El[]) {
  const byId = new Map(els.map((e) => [e.id, e]));
  const blocked = (e: El) => {
    for (let x: El | undefined = e; x; x = x.parent === undefined ? undefined : byId.get(x.parent)) if (x.hidden || x.inert) return true;
    return false;
  };
  const tabbable = els.filter((e) => {
    const control = CONTROLS.includes(e.tag);
    if (blocked(e) || (control && e.disabled) || (e.tag === "input" && e.type === "hidden")) return false;
    if (e.tabindex !== undefined) return e.tabindex >= 0;
    return control || (e.tag === "a" && e.href !== undefined) || e.contenteditable === true;
  });
  const positive = tabbable.filter((e) => (e.tabindex ?? 0) > 0).sort((a, b) => a.tabindex! - b.tabindex!);
  return [...positive, ...tabbable.filter((e) => (e.tabindex ?? 0) <= 0)].map((e) => e.id);
}
