/** Retrieval over a small, invented help centre: two ways to chunk it, three ways to rank it and two numbers to judge them. */

export interface Doc { id: string; title: string; sections: Array<{ heading: string; body: string }> }
export interface Chunk { id: string; text: string }
export interface Question { q: string; fact: string; kind: "same words" | "other words" | "exact code" }
export type Chunker = (docs: Doc[]) => Chunk[];
export type Ranker = (query: string, chunks: Chunk[]) => Chunk[];

export const DOCS: Doc[] = [
  { id: "solo", title: "Solo plan", sections: [
    { heading: "Price", body: "Solo costs 9 euros a month for one teacher and is billed on the first day of the month." },
    { heading: "Cancelling", body: "You can cancel at any time. Access stays until the end of the month that is already paid." },
    { heading: "Refunds", body: "Payments already made are not returned on this plan." },
  ] },
  { id: "studio", title: "Studio plan", sections: [
    { heading: "Price", body: "Studio costs 39 euros a month for up to ten teachers and can be billed once a year." },
    { heading: "Cancelling", body: "Cancel at least 14 days before the renewal date. Later requests take effect one month after that." },
    { heading: "Refunds", body: "A yearly payment is returned in part, for the full months that were not used." },
  ] },
  { id: "bookings", title: "Bookings", sections: [
    { heading: "Waiting list", body: "When a class is full, people can join the waiting list. The first person in line gets an email when a place opens and has two hours to take it." },
    { heading: "Late cancellation", body: "A booking cancelled less than 12 hours before the class still uses one credit." },
    { heading: "Attendance", body: "Teachers mark who came from the class screen, also without a network connection." },
  ] },
  { id: "payments", title: "Card payments", sections: [
    { heading: "Payouts", body: "Money from card sales reaches your bank account three working days after the sale." },
    { heading: "Error PAY-402", body: "PAY-402 means the bank declined the card. Ask the person to try another card or to call their bank." },
    { heading: "Error PAY-409", body: "PAY-409 means the same payment was sent twice. Only one charge is kept and nothing more is needed." },
  ] },
  { id: "access", title: "Accounts and access", sections: [
    { heading: "Password", body: "Choose Forgot password on the sign in page. The link in the email works for 30 minutes." },
    { heading: "Single sign on", body: "Single sign on is available on the Studio plan and is set up by an account owner." },
    { heading: "Removing a teacher", body: "An owner can remove a teacher. Their past classes stay in the reports." },
  ] },
  { id: "data", title: "Your data", sections: [
    { heading: "Export", body: "Owners can download all bookings and people as CSV files from the settings screen." },
    { heading: "Deletion", body: "After an account is closed, personal data is erased within 30 days." },
    { heading: "Error IMP-17", body: "IMP-17 means an import row has a date in a form that could not be read. Use year, month and day." },
  ] },
];

export const QUESTIONS: Question[] = [
  { q: "How much is the Solo plan?", fact: "Solo costs 9 euros a month", kind: "same words" },
  { q: "How many days before renewal must a Studio plan be cancelled?", fact: "Cancel at least 14 days before the renewal date", kind: "same words" },
  { q: "When does money from card sales reach my bank?", fact: "three working days after the sale", kind: "same words" },
  { q: "How long does the forgot password link work?", fact: "works for 30 minutes", kind: "same words" },
  { q: "What happens when a class is full?", fact: "people can join the waiting list", kind: "same words" },
  { q: "Can I get my money back on Studio?", fact: "A yearly payment is returned in part", kind: "other words" },
  { q: "I want to stop paying for Solo, what do I lose?", fact: "Access stays until the end of the month", kind: "other words" },
  { q: "A client dropped out an hour before the lesson, are they charged?", fact: "still uses one credit", kind: "other words" },
  { q: "Take everything out as a spreadsheet", fact: "download all bookings and people as CSV", kind: "other words" },
  { q: "Is our information wiped once we leave?", fact: "personal data is erased within 30 days", kind: "other words" },
  { q: "A staff member quit, what happens to their history?", fact: "Their past classes stay in the reports", kind: "other words" },
  { q: "PAY-402", fact: "PAY-402 means the bank declined the card", kind: "exact code" },
  { q: "What is PAY-409?", fact: "PAY-409 means the same payment was sent twice", kind: "exact code" },
  { q: "Import failed with IMP-17", fact: "IMP-17 means an import row has a date", kind: "exact code" },
];

const clean = (text: string): string => text.replace(/\s+/g, " ").trim();

/** Cuts each document every `size` words, wherever that falls. */
export const fixedSize = (size: number): Chunker => (docs) =>
  docs.flatMap((doc) => {
    const words = clean([`${doc.title}.`, ...doc.sections.map((s) => `${s.heading}. ${s.body}`)].join(" ")).split(" ");
    return Array.from({ length: Math.ceil(words.length / size) }, (_, i) => ({ id: `${doc.id}-${i}`, text: words.slice(i * size, (i + 1) * size).join(" ") }));
  });

/** One chunk per section, with the document title and heading kept in front. */
export const bySection: Chunker = (docs) =>
  docs.flatMap((doc) => doc.sections.map((s, i) => ({ id: `${doc.id}-${i}`, text: `${doc.title}. ${s.heading}. ${s.body}` })));

const STOP = new Set("a an and are at be by can do does for from how i in is it my of on or our so the their them they to we what when who with you your".split(" "));

export function terms(text: string): string[] {
  return (text.toLowerCase().match(/[a-z]+-\d+|[a-z0-9]+/g) ?? [])
    .filter((w) => !STOP.has(w))
    .map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
}

/** Highest score first; chunks that score nothing are left out. */
function order(chunks: Chunk[], score: (chunk: Chunk) => number): Chunk[] {
  return chunks.map((chunk) => ({ chunk, s: score(chunk) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.chunk.id.localeCompare(b.chunk.id)).map((x) => x.chunk);
}

/** BM25 with the usual defaults, k1 = 1.2 and b = 0.75. */
export const keyword: Ranker = (query, chunks) => {
  const docs = new Map(chunks.map((c) => [c.id, terms(c.text)]));
  const average = [...docs.values()].reduce((sum, d) => sum + d.length, 0) / docs.size;
  const df = new Map<string, number>();
  for (const d of docs.values()) for (const t of new Set(d)) df.set(t, (df.get(t) ?? 0) + 1);
  const wanted = [...new Set(terms(query))];
  return order(chunks, (chunk) => {
    const d = docs.get(chunk.id)!;
    return wanted.reduce((sum, t) => {
      const tf = d.filter((w) => w === t).length;
      if (!tf) return sum;
      const n = df.get(t)!;
      const idf = Math.log(1 + (docs.size - n + 0.5) / (n + 0.5));
      return sum + (idf * tf * 2.2) / (tf + 1.2 * (0.25 + (0.75 * d.length) / average));
    }, 0);
  });
};

// A table of related words, standing in for an embedding model. Words that are not listed, such as codes, mean nothing to it.
const CONCEPTS: Record<string, string> = {
  price: "price cost much euro fee paying paid pay billed",
  stop: "cancel cancelled cancelling stop quit leave left closed close remove dropped",
  refund: "refund returned back money payment charged charge credit",
  delete: "delete deletion erased wiped",
  export: "export download take spreadsheet csv file",
  data: "data information record history report bookings people everything",
  person: "teacher staff member client owner person",
  lesson: "class lesson booking place",
  queue: "waiting list line full",
  login: "password sign single access account",
  bank: "bank card sale payout",
  time: "day month year hour minute long before after date renewal",
};
const CONCEPT_OF = new Map(Object.entries(CONCEPTS).flatMap(([concept, words]) => terms(words).map((w) => [w, concept] as const)));

function vector(text: string): Map<string, number> {
  const v = new Map<string, number>();
  for (const t of terms(text)) {
    const concept = CONCEPT_OF.get(t);
    if (concept) v.set(concept, (v.get(concept) ?? 0) + 1);
  }
  return v;
}

function cosine(a: Map<string, number>, b: Map<string, number>): number {
  const length = (v: Map<string, number>) => Math.sqrt([...v.values()].reduce((sum, x) => sum + x * x, 0));
  const dot = [...a].reduce((sum, [k, x]) => sum + x * (b.get(k) ?? 0), 0);
  return dot ? dot / (length(a) * length(b)) : 0;
}

export const meaning: Ranker = (query, chunks) => {
  const q = vector(query);
  return order(chunks, (chunk) => cosine(q, vector(chunk.text)));
};

/** Reciprocal rank fusion: each list adds 1 / (k + rank), so only positions count, never scores. */
export function fuse(lists: Chunk[][], k = 60): Chunk[] {
  const score = new Map<string, number>();
  const byId = new Map<string, Chunk>();
  for (const list of lists) {
    list.forEach((chunk, i) => {
      byId.set(chunk.id, chunk);
      score.set(chunk.id, (score.get(chunk.id) ?? 0) + 1 / (k + i + 1));
    });
  }
  return order([...byId.values()], (chunk) => score.get(chunk.id)!);
}

export const hybrid: Ranker = (query, chunks) => fuse([keyword(query, chunks).slice(0, 10), meaning(query, chunks).slice(0, 10)]);

/** 1 for the first place, 2 for the second, 0 when the answer is not in the list. */
export function rankOfAnswer(ranked: Chunk[], fact: string): number {
  return ranked.findIndex((chunk) => chunk.text.includes(fact)) + 1;
}

export interface Score { found: number; total: number; mrr: number; words: number; missed: Question[] }

/** `found` counts questions whose answer is whole inside one of the top k chunks. */
export function evaluate(chunker: Chunker, ranker: Ranker, k = 3, questions = QUESTIONS): Score {
  const chunks = chunker(DOCS);
  let found = 0;
  let reciprocal = 0;
  let words = 0;
  const missed: Question[] = [];
  for (const question of questions) {
    const ranked = ranker(question.q, chunks);
    const rank = rankOfAnswer(ranked, question.fact);
    if (rank && rank <= k) found++;
    else missed.push(question);
    if (rank && rank <= 10) reciprocal += 1 / rank;
    words += ranked.slice(0, k).reduce((sum, c) => sum + c.text.split(" ").length, 0);
  }
  return { found, total: questions.length, mrr: reciprocal / questions.length, words: Math.round(words / questions.length), missed };
}

export const PIPELINES: Array<{ name: string; chunker: Chunker; ranker: Ranker }> = [
  { name: "fixed 30 words, keywords", chunker: fixedSize(30), ranker: keyword },
  { name: "by section, keywords", chunker: bySection, ranker: keyword },
  { name: "by section, meaning", chunker: bySection, ranker: meaning },
  { name: "by section, both fused", chunker: bySection, ranker: hybrid },
  { name: "fixed 30 words, both fused", chunker: fixedSize(30), ranker: hybrid },
];


// Reference solutions to the challenges.

export function overlapped(size: number, overlap: number): Chunker {
  if (overlap >= size) throw new Error("overlap must be smaller than the chunk size");
  return (docs) =>
    docs.flatMap((doc) => {
      const words = clean([`${doc.title}.`, ...doc.sections.map((s) => `${s.heading}. ${s.body}`)].join(" ")).split(" ");
      const chunks: Chunk[] = [];
      for (let start = 0; ; start += size - overlap) {
        chunks.push({ id: `${doc.id}-${chunks.length}`, text: words.slice(start, start + size).join(" ") });
        if (start + size >= words.length) return chunks;
      }
    });
}

export function ndcgAt(k: number, ranked: string[], grades: Record<string, number>): number {
  const gain = (values: number[]) => values.slice(0, k).reduce((sum, grade, i) => sum + grade / Math.log2(i + 2), 0);
  const best = gain(Object.values(grades).sort((a, b) => b - a));
  return best ? gain(ranked.map((id) => grades[id] ?? 0)) / best : 0;
}
