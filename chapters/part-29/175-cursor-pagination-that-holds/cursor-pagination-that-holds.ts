export type Row = { id: string; created: number };

// Newest first. The id breaks ties, so the order is complete: no two rows are equal.
export const newestFirst = (a: Row, b: Row) => b.created - a.created || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

export const offsetPage = (rows: Row[], offset: number, size: number) =>
  [...rows].sort(newestFirst).slice(offset, offset + size);

// Looks right, and loses any unread row that shares a timestamp with the last one seen.
export const timePage = (rows: Row[], after: Row | null, size: number) =>
  [...rows]
    .sort(newestFirst)
    .filter((row) => !after || row.created < after.created)
    .slice(0, size);

// As SQL: WHERE (created, id) < ($1, $2) ORDER BY created DESC, id DESC LIMIT $3
export const keysetPage = (rows: Row[], after: Row | null, size: number) =>
  [...rows]
    .sort(newestFirst)
    .filter((row) => !after || newestFirst(row, after) > 0)
    .slice(0, size);

// The cursor carries the filter it belongs to, so it cannot be replayed against another one.
// UTF-8 first, so any filter text works, then base64url, which is safe in a query string.
export const encodeCursor = (row: Row, scope: string) =>
  Buffer.from(JSON.stringify([scope, row.created, row.id]), "utf8").toString("base64url");

export function decodeCursor(text: string, scope: string): Row {
  let parts: unknown;
  try {
    parts = JSON.parse(Buffer.from(text, "base64url").toString("utf8"));
  } catch {
    throw new Error("bad cursor");
  }
  if (!Array.isArray(parts) || parts.length !== 3) throw new Error("bad cursor");
  const [cursorScope, created, id] = parts;
  if (cursorScope !== scope) throw new Error("cursor belongs to another query");
  if (typeof created !== "number" || typeof id !== "string") throw new Error("bad cursor");
  return { created, id };
}

export type Pager = (rows: Row[], seen: Row[], size: number) => Row[];

export const pagers = {
  offset: (rows, seen, size) => offsetPage(rows, seen.length, size),
  time: (rows, seen, size) => timePage(rows, seen.at(-1) ?? null, size),
  keyset: (rows, seen, size) => keysetPage(rows, seen.at(-1) ?? null, size),
} satisfies Record<string, Pager>;

// Reads every page, letting the caller change the data after the first one.
export function readAll(start: Row[], pager: Pager, size: number, change: (rows: Row[]) => Row[] = (rows) => rows) {
  let rows = start;
  const seen: Row[] = [];
  for (let page = pager(rows, seen, size); page.length; page = pager(rows, seen, size)) {
    const first = seen.length === 0;
    seen.push(...page);
    if (first) rows = change(rows);
  }
  return seen.map((row) => row.id);
}

// The closest newer rows: walk the other way, take the first few, then restore the order.
export const previousPage = (rows: Row[], before: Row, size: number) =>
  [...rows]
    .sort(newestFirst)
    .filter((row) => newestFirst(row, before) < 0)
    .slice(-size);

// Ask for one row more than the page needs. It is the proof that another page exists.
export function pageWithNext(rows: Row[], after: Row | null, size: number) {
  const found = keysetPage(rows, after, size + 1);
  const page = found.slice(0, size);
  return { rows: page, next: found.length > size ? page.at(-1)! : null };
}
