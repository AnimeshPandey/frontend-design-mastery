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

type Field = { name: string; label?: string; aliases?: string[]; required?: boolean; type?: "text" | "email" | "number" | "date" };
type PreviewError = { line: number; field: string | null; message: string };

function parseCsv(text: string): { records: { line: number; cells: string[] }[]; error?: PreviewError } {
  const s = text.startsWith("﻿") ? text.slice(1) : text;
  const records: { line: number; cells: string[] }[] = [];
  let line = 1;
  let i = 0;
  while (i < s.length) {
    const start = line;
    const cells: string[] = [];
    let cell = "";
    let quotedAny = false;
    for (;;) {
      if (s[i] === '"' && cell === "") {
        quotedAny = true;
        i++;
        for (;;) {
          if (i >= s.length) return { records, error: { line: start, field: null, message: "unterminated quote" } };
          if (s[i] === '"' && s[i + 1] === '"') (cell += '"'), (i += 2);
          else if (s[i] === '"') {
            i++;
            break;
          } else {
            if (s[i] === "\n") line++;
            cell += s[i++];
          }
        }
      }
      if (i >= s.length || s[i] === "\n" || (s[i] === "\r" && s[i + 1] === "\n")) {
        cells.push(cell);
        i += s[i] === "\r" ? 2 : 1;
        line++;
        break;
      }
      if (s[i] === ",") {
        cells.push(cell);
        cell = "";
        i++;
        continue;
      }
      cell += s[i++];
    }
    if (cells.length === 1 && cells[0] === "" && !quotedAny) continue;
    records.push({ line: start, cells });
  }
  return { records };
}

const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isDate(v: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return mo >= 1 && mo <= 12 && d >= 1 && d <= (mo === 2 && leap ? 29 : DAYS[mo - 1]!);
}

function check(v: string, f: Field) {
  if (v === "") return f.required ? "required" : null;
  if (f.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "not an email";
  if (f.type === "number" && !/^-?\d+(\.\d+)?$/.test(v)) return "not a number";
  if (f.type === "date" && !isDate(v)) return "not a date";
  return null;
}

export function previewImport(text: string, fields: Field[]) {
  const { records, error } = parseCsv(text);
  const mapping: Record<string, number> = {};
  const unmapped: string[] = [];
  const rows: { line: number; values: Record<string, string> }[] = [];
  const errors: PreviewError[] = [];
  const [header, ...data] = records;
  if (header) {
    header.cells.forEach((h, col) => {
      const key = h.trim().toLowerCase();
      const f = fields.find((x) => [x.name, x.label, ...(x.aliases ?? [])].some((n) => n?.toLowerCase() === key));
      if (f && !(f.name in mapping)) mapping[f.name] = col;
      else unmapped.push(h.trim());
    });
    for (const f of fields) if (f.required && !(f.name in mapping)) errors.push({ line: header.line, field: f.name, message: "missing column" });
    for (const r of data) {
      if (r.cells.length !== header.cells.length) {
        errors.push({ line: r.line, field: null, message: `expected ${header.cells.length} columns, got ${r.cells.length}` });
        continue;
      }
      const values: Record<string, string> = {};
      const found: PreviewError[] = [];
      for (const f of fields) {
        if (!(f.name in mapping)) continue;
        const v = r.cells[mapping[f.name]!]!.trim();
        const problem = check(v, f);
        if (problem) found.push({ line: r.line, field: f.name, message: problem });
        values[f.name] = v;
      }
      if (found.length) errors.push(...found);
      else rows.push({ line: r.line, values });
    }
  }
  if (error) errors.push(error);
  return { mapping, unmapped, rows, errors };
}

type Row = Record<string, unknown>;

function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && same((a as Row)[k], (b as Row)[k]));
  }
  return false;
}

export function planUndo(log: { id: string; before: Row | null; after: Row }[], current: Record<string, Row | undefined>) {
  const changes = new Map<string, { before: Row | null; after: Row }>();
  for (const e of log) {
    const seen = changes.get(e.id);
    changes.set(e.id, { before: seen ? seen.before : e.before, after: e.after });
  }
  const restore: { id: string; row: Row }[] = [];
  const del: string[] = [];
  const skipped: { id: string; reason: string }[] = [];
  for (const [id, { before, after }] of changes) {
    const now = current[id];
    if (now === undefined) skipped.push({ id, reason: "deleted since import" });
    else if (!same(now, after)) skipped.push({ id, reason: "edited since import" });
    else if (before === null) del.push(id);
    else restore.push({ id, row: before });
  }
  return { restore, delete: del, skipped };
}
