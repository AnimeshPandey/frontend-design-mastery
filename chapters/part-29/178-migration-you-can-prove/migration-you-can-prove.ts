// A row as read from the customer's export: every field is text.
export type SourceRow = { id: string; email: string; amount: string; date: string };
export type Customer = { sourceId: string; email: string; cents: number; joined: string };
export type Rejected = { id: string; reason: string; cents: number | null; row: SourceRow };
export type DateOrder = "DMY" | "MDY";

// Strict parsers give null when unsure. They never guess.
export function parseAmount(text: string): number | null {
  // A grouped number never starts with 0, so "0,500" is not read as five hundred.
  const match = /^(-?)([1-9]\d{0,2}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const [, sign, whole, fraction = ""] = match;
  const cents = Number(whole!.replaceAll(",", "")) * 100 + Number(fraction.padEnd(2, "0"));
  // Beyond this, whole numbers are no longer exact.
  if (!Number.isSafeInteger(cents)) return null;
  return sign && cents !== 0 ? -cents : cents;
}

export function parseDate(text: string, order: DateOrder): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text.trim());
  if (!match) return null;
  const [first, second, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const [day, month] = order === "DMY" ? [first, second] : [second, first];
  const date = new Date(Date.UTC(year, month - 1, day));
  // 31 February would roll into March, so the parts must survive the round trip.
  // The year is checked too: Date.UTC reads years 0 to 99 as 1900 to 1999.
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

// The script written on the first afternoon. It accepts everything.
export function naiveImport(rows: SourceRow[], table: Customer[]) {
  for (const row of rows) {
    // Month first, and out of range parts roll over. What `new Date` does with
    // slashes is not in the standard, so it is spelled out here.
    const [month, day, year] = row.date.split("/").map(Number);
    table.push({
      sourceId: row.id,
      email: row.email,
      cents: Math.round((Number.parseFloat(row.amount) || 0) * 100),
      joined: new Date(Date.UTC(year!, month! - 1, day!)).toISOString().slice(0, 10),
    });
  }
}

// Keyed by the source id, so a second run replaces rows and adds none.
export function verifiedImport(rows: SourceRow[], table: Map<string, Customer>, order: DateOrder): Rejected[] {
  const rejected: Rejected[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    const cents = parseAmount(row.amount);
    const joined = parseDate(row.date, order);
    const reason = !row.id.trim() ? "no id" : seen.has(row.id) ? "duplicate id" : cents === null ? "bad amount" : joined === null ? "bad date" : null;
    seen.add(row.id);
    if (reason) rejected.push({ id: row.id, reason, cents, row });
    else table.set(row.id, { sourceId: row.id, email: row.email.trim().toLowerCase(), cents: cents!, joined: joined! });
  }
  return rejected;
}

// Totals reported by the customer's own system, not worked out by the importer.
export type Control = { rows: number; cents: number };

export function reconcile(control: Control, loaded: Customer[], rejected: Rejected[]) {
  const sum = (list: { cents: number | null }[]) => list.reduce((total, item) => total + (item.cents ?? 0), 0);
  return {
    missingRows: control.rows - loaded.length - rejected.length,
    missingCents: control.cents - sum(loaded) - sum(rejected),
  };
}

export const money = (cents: number) => (cents / 100).toFixed(2);

// Reference solutions for the challenges.
export function parseEuroAmount(text: string): number | null {
  const match = /^(-?)([1-9]\d{0,2}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  const [, sign, whole, fraction = ""] = match;
  const cents = Number(whole!.replaceAll(".", "")) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) return null;
  return sign && cents !== 0 ? -cents : cents;
}

export function compare(source: Customer[], target: Customer[]) {
  const loaded = new Map(target.map((c) => [c.sourceId, c]));
  const wanted = new Set(source.map((c) => c.sourceId));
  return {
    missing: source.filter((c) => !loaded.has(c.sourceId)).map((c) => c.sourceId).sort(),
    extra: target.filter((c) => !wanted.has(c.sourceId)).map((c) => c.sourceId).sort(),
    changed: source
      .filter((c) => {
        const other = loaded.get(c.sourceId);
        return other && (other.email !== c.email || other.cents !== c.cents || other.joined !== c.joined);
      })
      .map((c) => c.sourceId)
      .sort(),
  };
}
