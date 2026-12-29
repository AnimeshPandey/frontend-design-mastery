/**
 * Supplier invoices become ledger rows. Every reply from the model is valid JSON, and some of
 * the values in it are wrong. This models which rows a person has to see.
 */

export type Line = { qty: number; unitCents: number };
export type Invoice = { supplier: string; number: string; date: string; currency: string; lines: Line[]; totalCents: number };
export type Doc = {
  id: number;
  /** What the paper says. Production code never has this; the model and the score need it. */
  truth: Invoice;
  received: string;
  /** The total on the open purchase order in the customer's own system, when there is one. */
  orderCents: number | null;
  /** The print is unclear: every read goes wrong the same way, line and total together. */
  smudged: boolean;
};

export const SUPPLIERS = ["Harbour Paper", "Nordlicht GmbH", "Quill and Sons", "Tamarind Foods", "Verity Print"];
export const CURRENCIES = ["EUR", "GBP", "USD"];

const DAY = 86_400_000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);
export const sumOf = (lines: Line[]) => lines.reduce((sum, line) => sum + line.qty * line.unitCents, 0);

/** A number in [0, 1) fixed by its keys, so every run sees the same documents and mistakes. */
export function chance(...keys: number[]): number {
  let hash = 2166136261;
  for (const key of keys) {
    hash = Math.imul(hash ^ key, 16777619);
    hash = Math.imul(hash ^ (hash >>> 15), 2246822507);
    hash ^= hash >>> 13;
  }
  return (hash >>> 0) / 4294967296;
}

export function documents(count = 2000): Doc[] {
  return Array.from({ length: count }, (_, id) => {
    const pick = (salt: number, size: number) => Math.floor(chance(id, salt) * size);
    const lines = Array.from({ length: 1 + pick(2, 4) }, (_, i) => ({ qty: 1 + pick(10 + i, 9), unitCents: 1000 + pick(20 + i, 90_000) }));
    const issued = Date.UTC(2026, 0, 1) + pick(3, 330) * DAY;
    const truth = { supplier: SUPPLIERS[pick(1, SUPPLIERS.length)]!, number: `INV-${10_000 + pick(8, 90_000)}`, date: iso(issued), currency: CURRENCIES[pick(4, CURRENCIES.length)]!, lines, totalCents: sumOf(lines) };
    return {
      id,
      truth,
      received: iso(issued + (1 + pick(5, 20)) * DAY),
      orderCents: chance(id, 6) < 0.7 ? truth.totalCents : null,
      smudged: chance(id, 7) < 0.02,
    };
  });
}

function otherDigit(value: number, id: number, attempt: number): number {
  const digits = [...String(value)];
  const at = Math.floor(chance(id, attempt, 31) * digits.length);
  digits[at] = String((Number(digits[at]) + 1 + Math.floor(chance(id, attempt, 32) * 9)) % 10);
  return Number(digits.join(""));
}

const monthAndDaySwapped = (date: string) => `${date.slice(0, 4)}-${date.slice(8)}-${date.slice(5, 7)}`;

/** Stands in for the model: the truth with seeded mistakes, always as valid JSON. */
export function read(doc: Doc, attempt: number): string {
  const reply = structuredClone(doc.truth);
  const slips = (kind: number, rate: number) => chance(doc.id, attempt, kind) < rate;
  // Slips that differ from one read to the next.
  if (slips(1, 0.02)) reply.totalCents = otherDigit(reply.totalCents, doc.id, attempt);
  if (slips(2, 0.02)) reply.lines[0]!.unitCents = otherDigit(reply.lines[0]!.unitCents, doc.id + 1, attempt);
  if (slips(3, 0.01) && reply.lines.length > 1) reply.lines.pop();
  if (slips(4, 0.01)) reply.supplier = reply.supplier.split(" ")[0]!;
  // Nothing else in the document or the records can confirm an invoice number.
  if (slips(5, 0.01)) reply.number = `INV-${otherDigit(Number(reply.number.slice(4)), doc.id + 2, attempt)}`;
  // Mistakes that come back on every read. One supplier writes the day first.
  if (doc.truth.supplier === "Nordlicht GmbH" && chance(doc.id, 9) < 0.3) reply.date = monthAndDaySwapped(reply.date);
  if (doc.smudged) {
    const line = reply.lines.at(-1)!;
    line.unitCents += 600;
    reply.totalCents += 600 * line.qty;
  }
  return JSON.stringify(reply);
}

const isDate = (text: string) => /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text)) && iso(Date.parse(text)) === text;
const isCount = (value: number, least: number) => Number.isInteger(value) && value >= least;

/** What a schema can say: the fields are there and each holds the right kind of value. */
export function shapeProblems(row: Invoice): string[] {
  const found: string[] = [];
  if (typeof row.supplier !== "string" || row.supplier === "") found.push("no supplier");
  if (!/^INV-\d+$/.test(row.number)) found.push("no invoice number");
  if (!isDate(row.date)) found.push("the date is not a real date");
  if (!CURRENCIES.includes(row.currency)) found.push("unknown currency");
  if (!Array.isArray(row.lines) || row.lines.length === 0 || !row.lines.every((line) => isCount(line.qty, 1) && isCount(line.unitCents, 0))) found.push("bad lines");
  if (!isCount(row.totalCents, 0)) found.push("bad total");
  return found;
}

/** What the document says about itself: its parts have to agree with each other. */
export function sumProblems(row: Invoice, received: string): string[] {
  const found: string[] = [];
  if (sumOf(row.lines) !== row.totalCents) found.push("the lines do not add up to the total");
  const age = (Date.parse(received) - Date.parse(row.date)) / DAY;
  if (age < 0 || age > 90) found.push("the date is not in the 90 days before it arrived");
  return found;
}

/** What the customer already knows: who they buy from, and what they ordered. */
export function recordProblems(row: Invoice, orderCents: number | null): string[] {
  const found: string[] = [];
  if (!SUPPLIERS.includes(row.supplier)) found.push("the supplier is not on file");
  if (orderCents !== null && row.totalCents !== orderCents) found.push("the total differs from the purchase order");
  return found;
}

export const FIELDS = ["supplier", "number", "date", "currency", "lines", "totalCents"] as const;
export const differences = (a: Invoice, b: Invoice): string[] => FIELDS.filter((field) => JSON.stringify(a[field]) !== JSON.stringify(b[field]));

export type Checks = { shape?: boolean; sums?: boolean; records?: boolean; twice?: boolean };
export const POLICIES: [string, Checks][] = [
  ["accept any JSON", {}],
  ["check the shape", { shape: true }],
  ["and the sums and dates", { shape: true, sums: true }],
  ["and a second read", { shape: true, sums: true, twice: true }],
  ["or the customer's records", { shape: true, sums: true, records: true }],
  ["records and a second read", { shape: true, sums: true, records: true, twice: true }],
];

/** One document: the row to post, or the reasons a person has to look. */
export function decide(doc: Doc, checks: Checks): { row: Invoice | null; why: string[]; reads: number } {
  const row = JSON.parse(read(doc, 0)) as Invoice;
  let why = checks.shape ? shapeProblems(row) : [];
  if (why.length === 0) {
    why = [...(checks.sums ? sumProblems(row, doc.received) : []), ...(checks.records ? recordProblems(row, doc.orderCents) : [])];
  }
  // The second read costs a model call, so only rows that passed everything free get one.
  let reads = 1;
  if (why.length === 0 && checks.twice) {
    reads = 2;
    why = differences(row, JSON.parse(read(doc, 1)) as Invoice).map((field) => `two reads disagree on ${field}`);
  }
  return { row: why.length === 0 ? row : null, why, reads };
}

export function run(docs: Doc[], checks: Checks) {
  const accepted: { doc: Doc; row: Invoice }[] = [];
  let review = 0;
  let reads = 0;
  for (const doc of docs) {
    const decision = decide(doc, checks);
    reads += decision.reads;
    if (decision.row) accepted.push({ doc, row: decision.row });
    else review += 1;
  }
  const wrong = accepted.filter(({ doc, row }) => differences(row, doc.truth).length > 0);
  return { accepted, wrong, review, reads };
}

/** The Wilson score bound: the highest error rate still consistent with a sample, at 95 percent. */
export function upperBound(errors: number, sampled: number, z = 1.96): number {
  if (sampled === 0) return 1;
  const rate = errors / sampled;
  const z2 = z * z;
  return (rate + z2 / (2 * sampled) + z * Math.sqrt((rate * (1 - rate)) / sampled + z2 / (4 * sampled * sampled))) / (1 + z2 / sampled);
}

/** A person rereads every `every`th posted row against its document. */
export function audit(docs: Doc[], checks: Checks, every: number) {
  const { accepted } = run(docs, checks);
  const sample = accepted.filter((_, i) => i % every === 0);
  const errors = sample.filter(({ doc, row }) => differences(row, doc.truth).length > 0).length;
  return { sampled: sample.length, errors, bound: upperBound(errors, sample.length) };
}


/** Challenge 1: with no errors, the Wilson bound is z*z / (n + z*z), solved here for n. */
export const samplesNeeded = (rate: number, z = 1.96): number => Math.ceil((z * z * (1 - rate)) / rate);

/** Challenge 2: field by field, the value that more than half of the reads give. */
export function majority(reads: Invoice[]): { row: Invoice | null; disputed: string[] } {
  const row: Record<string, unknown> = {};
  const disputed: string[] = [];
  for (const field of FIELDS) {
    const texts = reads.map((reply) => JSON.stringify(reply[field]));
    const winner = texts.find((text) => texts.filter((other) => other === text).length * 2 > reads.length);
    if (winner === undefined) disputed.push(field);
    else row[field] = JSON.parse(winner) as unknown;
  }
  return { row: disputed.length === 0 ? (row as Invoice) : null, disputed };
}
