import { mulberry32, type Rng } from "../../../lib/rng.js";

export const ROWS = 50_000;

export type ImportFile = { seed: number; closeAt: number | null };

// 10% of people close the tab partway through; rows are drawn from each file's own seed so every policy sees the same file.
export function files(rng: Rng, n: number): ImportFile[] {
  return Array.from({ length: n }, () => ({ seed: Math.floor(rng.next() * 2 ** 31), closeAt: rng.next() < 0.1 ? rng.next() : null }));
}

// 2% of rows are bad; a request fails before the server 0.2% of the time and after it commits 0.1%.
function rowsOf(f: ImportFile) {
  const r = mulberry32(f.seed);
  return Array.from({ length: ROWS }, () => ({ bad: r.next() < 0.02, net: r.next() }));
}

export const IMPORT = [
  { how: "one request, all or nothing (20 s upload, 30 s to check)", mode: "single" },
  { how: "row by row from the browser, 6 at a time, retrying failures", mode: "rows" },
  { how: "batches of 500, 1.5 s each, with an idempotency key per batch", mode: "batches" },
  { how: "check the file in a worker first (3 s), then a server job in keyed batches", mode: "job" },
] as const;
export type Import = (typeof IMPORT)[number];

export function importFile(f: ImportFile, p: Import) {
  const rows = rowsOf(f);
  const firstBad = rows.findIndex((r) => r.bad);
  const good = rows.filter((r) => !r.bad).length;
  if (p.mode === "single") return { duplicates: 0, written: 0, firstError: 50, allErrors: 50 };
  if (p.mode === "job") return { duplicates: 0, written: 0, firstError: (3 * firstBad) / ROWS, allErrors: 3 };
  if (p.mode === "batches") return { duplicates: 0, written: good, firstError: 1.5 * (Math.floor(firstBad / 500) + 1), allErrors: 150 };
  const stop = f.closeAt === null ? ROWS : Math.floor(f.closeAt * ROWS);
  let duplicates = 0;
  let before = 0;
  rows.forEach((r, i) => {
    if (r.bad) return;
    if (r.net >= 0.002 && r.net < 0.003) duplicates++;
    if (i < stop && f.closeAt !== null) before++;
  });
  return { duplicates: duplicates + before, written: good, firstError: firstBad * 0.005, allErrors: ROWS * 0.005 };
}

export function imports(fs: ImportFile[], p: Import) {
  const rs = fs.map((f) => importFile(f, p));
  const mean = (k: keyof (typeof rs)[number]) => rs.reduce((s, r) => s + r[k], 0) / rs.length;
  return { duplicates: mean("duplicates"), written: mean("written"), firstError: mean("firstError"), allErrors: mean("allErrors") };
}

export const MATCHING = 12_000;
const DAY = 86_400;
const JOB = 600;

export type Selection = { leave: number[]; enter: { at: number; pos: number }[] };

// 12,000 rows match the filter when the user confirms; others edit each row about once a day, so rows leave the
// filter and new ones join while a 10 minute job runs.
export function selections(rng: Rng, n: number): Selection[] {
  return Array.from({ length: n }, () => {
    const leave = Array.from({ length: MATCHING }, () => -DAY * Math.log(1 - rng.next()));
    const enter: { at: number; pos: number }[] = [];
    for (let t = -DAY * Math.log(1 - rng.next()) / MATCHING; t < JOB + 72; t += (-DAY * Math.log(1 - rng.next())) / MATCHING) enter.push({ at: t, pos: rng.next() });
    return { leave, enter };
  });
}

export const SELECT = [
  { how: "send the ids on the current page (50)", mode: "page", wait: 0 },
  { how: "fetch every id in the browser (240 pages), then send them", mode: "ids", wait: 72 },
  { how: "send the filter; each batch re-runs it", mode: "filter", wait: 0 },
  { how: "send the filter; the server fixes the ids at confirmation and re-checks each", mode: "snapshot", wait: 0 },
] as const;
export type Select = (typeof SELECT)[number];

export function bulkEdit(ss: Selection[], p: Select) {
  let missed = 0;
  let stale = 0;
  let unseen = 0;
  for (const s of ss) {
    s.leave.forEach((leave, i) => {
      const at = p.wait + (JOB * i) / MATCHING;
      const matches = leave > at;
      if (p.mode === "page" && i >= 50 && matches) missed++;
      if (p.mode === "ids" && !matches) stale++;
    });
    if (p.mode === "filter") for (const e of s.enter) if (e.at < JOB * e.pos) unseen++;
  }
  const per = (x: number) => x / ss.length;
  return { missed: per(missed), stale: per(stale), unseen: per(unseen), wait: p.wait };
}

export type WrongImport = { days: number; backupAge: number; created: number; editedCreated: number; editedUpdated: number; support: number };

// A bad import of 50,000 rows (60% new, 40% updates) is found 0-7 days later; others edit each imported row
// with chance 1 - e^(-days/20); the tenant makes 2,000 other edits a day; the nightly backup is 0-1 day older.
export function wrongImports(rng: Rng, n: number): WrongImport[] {
  return Array.from({ length: n }, () => {
    const days = 7 * rng.next();
    const p = 1 - Math.exp(-days / 20);
    let created = 0;
    let editedCreated = 0;
    let editedUpdated = 0;
    for (let i = 0; i < ROWS; i++) {
      const isNew = rng.next() < 0.6;
      const edited = rng.next() < p;
      if (isNew) created++;
      if (edited && isNew) editedCreated++;
      if (edited && !isNew) editedUpdated++;
    }
    return { days, backupAge: rng.next(), created, editedCreated, editedUpdated, support: 4 + 20 * rng.next() };
  });
}

export const UNDO = [
  { how: "support restores last night's backup", mode: "backup" },
  { how: "delete the rows the import created", mode: "delete" },
  { how: "restore every row's old values from the import's change log", mode: "restore" },
  { how: "the same, but skip rows edited since and list them", mode: "careful" },
] as const;
export type Undo = (typeof UNDO)[number];

export function undo(ws: WrongImport[], p: Undo) {
  let silent = 0;
  let listed = 0;
  let lost = 0;
  let hours = 0;
  for (const w of ws) {
    const edited = w.editedCreated + w.editedUpdated;
    if (p.mode === "backup") {
      lost += edited + 2_000 * (w.days + w.backupAge);
      hours += w.support;
    }
    if (p.mode === "delete") {
      silent += ROWS - w.created;
      lost += w.editedCreated;
    }
    if (p.mode === "restore") lost += edited;
    if (p.mode === "careful") listed += edited;
  }
  const per = (x: number) => x / ws.length;
  return { silent: per(silent), listed: per(listed), lost: per(lost), hours: per(hours) };
}
