import type { Rng } from "../../../lib/rng.js";

export const DOCS = 20_000;
export const GROUPS = 40;
export const USERS = 2_000;
export const K = 10;

// Group 0 is "all staff"; every user is in it.
export type Corpus = { docGroups: number[][]; userGroups: Set<number>[]; byGroup: number[][] };

export function corpus(rng: Rng): Corpus {
  const docGroups = Array.from({ length: DOCS }, () => {
    if (rng.next() < 0.1) return [0];
    return rng.next() < 0.7 ? [rng.int(1, GROUPS - 1)] : [rng.int(1, GROUPS - 1), rng.int(1, GROUPS - 1)];
  });
  const userGroups = Array.from({ length: USERS }, () => {
    const s = new Set([0]);
    const n = rng.int(1, 3);
    while (s.size < n + 1) s.add(rng.int(1, GROUPS - 1));
    return s;
  });
  const byGroup: number[][] = Array.from({ length: GROUPS }, () => []);
  docGroups.forEach((gs, d) => gs.forEach((g) => byGroup[g]!.push(d)));
  return { docGroups, userGroups, byGroup };
}

export const readable = (c: Corpus, groups: Set<number>, doc: number) => c.docGroups[doc]!.some((g) => groups.has(g));

export type Query = { user: number; at: number; ranking: number[]; relevant: Set<number> };

// Broad questions: 200 relevant documents, 1 in 20 picked from the asker's own groups.
export function queries(rng: Rng, c: Corpus, n: number): Query[] {
  return Array.from({ length: n }, () => {
    const user = rng.int(0, USERS - 1);
    const mine = [...c.userGroups[user]!];
    const relevant = new Set<number>();
    while (relevant.size < 200) {
      const pool = rng.next() < 0.05 ? c.byGroup[mine[rng.int(0, mine.length - 1)]!]! : null;
      relevant.add(pool ? pool[rng.int(0, pool.length - 1)]! : rng.int(0, DOCS - 1));
    }
    const score = new Map<number, number>();
    for (const d of relevant) score.set(d, 0.45 + 0.55 * rng.next());
    for (let i = 0; i < 300; i++) {
      const d = rng.int(0, DOCS - 1);
      if (!score.has(d)) score.set(d, 0.6 * rng.next());
    }
    const ranking = [...score.keys()].sort((a, b) => score.get(b)! - score.get(a)!);
    return { user, at: rng.int(0, 86_399), ranking, relevant };
  });
}

export const WHERE = ["no permission check", "top 10, then drop what the user cannot open", "top 50, then drop what the user cannot open", "filter by the user's groups inside the index"] as const;
export type Where = (typeof WHERE)[number];

export function retrieve(c: Corpus, q: Query, how: Where, groups = c.userGroups[q.user]!): number[] {
  const can = (d: number) => readable(c, groups, d);
  if (how === WHERE[0]) return q.ranking.slice(0, K);
  if (how === WHERE[1]) return q.ranking.slice(0, K).filter(can);
  if (how === WHERE[2]) return q.ranking.slice(0, 50).filter(can).slice(0, K);
  return q.ranking.filter(can).slice(0, K);
}

export function where(c: Corpus, qs: Query[], how: Where) {
  let leaks = 0;
  let recall = 0;
  let counted = 0;
  let thin = 0;
  for (const q of qs) {
    const groups = c.userGroups[q.user]!;
    const got = retrieve(c, q, how);
    if (got.some((d) => !readable(c, groups, d))) leaks++;
    if (got.length < 3) thin++;
    const allowed = [...q.relevant].filter((d) => readable(c, groups, d));
    if (allowed.length === 0) continue;
    counted++;
    recall += got.filter((d) => allowed.includes(d)).length / Math.min(K, allowed.length);
  }
  return { leaks: leaks / qs.length, recall: recall / counted, thin: thin / qs.length, checked: how === WHERE[0] || how === WHERE[3] ? 0 : how === WHERE[1] ? K : 50 };
}

export type Removal = { user: number; group: number; at: number };
export function removals(rng: Rng, c: Corpus, n: number): Removal[] {
  return Array.from({ length: n }, () => {
    const user = rng.int(0, USERS - 1);
    const gs = [...c.userGroups[user]!].filter((g) => g !== 0);
    return { user, group: gs[rng.int(0, gs.length - 1)]!, at: rng.int(0, 86_399) };
  });
}

export const SYNC = ["index synced every 6 hours", "index synced from a change feed within 60 seconds", "synced every 6 hours, cited documents checked live"] as const;
export type Sync = (typeof SYNC)[number];

export function stale(c: Corpus, qs: Query[], rs: Removal[], how: Sync) {
  let leaks = 0;
  const groupsAt = (user: number, t: number) => {
    const s = new Set(c.userGroups[user]);
    for (const r of rs) if (r.user === user && r.at <= t) s.delete(r.group);
    return s;
  };
  for (const q of qs) {
    const synced = how === SYNC[1] ? q.at - 60 : Math.floor(q.at / 21_600) * 21_600;
    const live = groupsAt(q.user, q.at);
    let got = retrieve(c, q, WHERE[3], groupsAt(q.user, synced));
    if (how === SYNC[2]) got = got.filter((d) => readable(c, live, d));
    if (got.some((d) => !readable(c, live, d))) leaks++;
  }
  return { leaksPer10k: (leaks / qs.length) * 10_000, extraMs: how === SYNC[2] ? 15 : 0 };
}

const WORDS = "revenue churn renewal contract region quarter budget forecast pipeline hiring launch pricing discount margin vendor audit policy incident outage roadmap".split(" ");
export type Citation = { source: number; quote: string };
export type Sentence = { text: string; citations: Citation[]; supported: boolean };
export type Answer = { sources: string[]; sentences: Sentence[] };

const sourceText = (rng: Rng) =>
  Array.from({ length: 80 }, (_, i) => (i % 7 === 3 ? (rng.next() < 0.5 ? `${rng.int(2, 99)}%` : `${rng.int(10, 999)}`) : WORDS[rng.int(0, WORDS.length - 1)]!)).join(" ");

// Kinds of citation, by share: exact, reformatted, paraphrased, wrong source, wrong number, invented, source not provided.
export const KINDS = [0.62, 0.1, 0.04, 0.08, 0.06, 0.05, 0.05];

export function answers(rng: Rng, n: number): Answer[] {
  return Array.from({ length: n }, () => {
    const sources = Array.from({ length: 5 }, () => sourceText(rng));
    const sentences = Array.from({ length: rng.int(4, 8) }, () => {
      const s = rng.int(0, 4);
      const words = sources[s]!.split(" ");
      const start = rng.int(0, words.length - 12);
      const span = words.slice(start, start + rng.int(8, 12));
      const quote = span.join(" ");
      const number = span.find((w) => /\d/.test(w)) ?? "0";
      let roll = rng.next();
      let kind = 0;
      while (kind < KINDS.length - 1 && roll >= KINDS[kind]!) roll -= KINDS[kind++]!;
      const stated = kind === 4 ? number.replace(/\d+/, (d) => String(Number(d) + 1)) : number;
      const cite: Citation =
        kind === 1 ? { source: s, quote: quote.toUpperCase().replace(/ /g, "  ") }
        : kind === 2 ? { source: s, quote: span.map((w, i) => (i === 1 ? "about" : w)).join(" ") }
        : kind === 3 ? { source: (s + 1) % 5, quote }
        : kind === 5 ? { source: s, quote: [...span].reverse().join(" ") }
        : kind === 6 ? { source: 5 + rng.int(0, 4), quote }
        : { source: s, quote };
      return { text: `The ${span[0]} figure was ${stated} for this ${span.at(-1)}.`, citations: [cite], supported: kind <= 2 };
    });
    return { sources, sentences };
  });
}

export const normalise = (s: string) => s.toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();
export const numbersIn = (s: string): string[] => s.match(/\b\d+(?:\.\d+)?%?/g) ?? [];

export const VERIFY = ["trust every citation", "the cited source was in the context", "the quote appears exactly in the cited source", "the normalised quote is in the source and holds the sentence's numbers"] as const;
export type Verify = (typeof VERIFY)[number];

export function passes(a: Answer, sentence: Sentence, how: Verify): boolean {
  return sentence.citations.some(({ source, quote }) => {
    const doc = a.sources[source];
    if (how === VERIFY[0]) return true;
    if (doc === undefined) return false;
    if (how === VERIFY[1]) return true;
    if (how === VERIFY[2]) return doc.includes(quote);
    const q = normalise(quote);
    return normalise(doc).includes(q) && numbersIn(sentence.text).every((n) => numbersIn(q).includes(n));
  });
}

export function verify(as: Answer[], how: Verify) {
  let missed = 0;
  let falseAlarms = 0;
  let total = 0;
  for (const a of as)
    for (const s of a.sentences) {
      total++;
      const ok = passes(a, s, how);
      if (ok && !s.supported) missed++;
      if (!ok && s.supported) falseAlarms++;
    }
  return { missedPer1000: (missed / total) * 1_000, falseAlarmsPer1000: (falseAlarms / total) * 1_000, sentences: total };
}

export function permittedTopK(fetchPage: (n: number) => string[], checkBatch: (ids: string[]) => boolean[], k: number, { maxPages = 5 } = {}) {
  const ids: string[] = [];
  const seen = new Set<string>();
  let pages = 0;
  let checks = 0;
  while (ids.length < k && pages < maxPages) {
    const page = fetchPage(pages++);
    if (page.length === 0) return { ids, pages, checks, complete: true };
    const fresh = page.filter((id) => !seen.has(id) && Boolean(seen.add(id)));
    if (fresh.length === 0) continue;
    checks++;
    checkBatch(fresh).forEach((ok, i) => {
      if (ok && ids.length < k) ids.push(fresh[i]!);
    });
  }
  return { ids, pages, checks, complete: ids.length >= k };
}

export type CitedSentence = { text: string; citations: { source: string; quote: string }[] };

const NUMBER = /\b\d+(?:\.\d+)?%?/g;
const norm = (s: string) => normalise(s.replace(/[–—]/g, "-")).replace(/(\d),(?=\d{3}\b)/g, "$1");

export function verifyCitations(sentences: CitedSentence[], sources: Record<string, string>) {
  return sentences.map(({ text, citations }, sentence) => {
    if (citations.length === 0) return { sentence, supported: false, problems: ["no citation"] };
    const problems: string[] = [];
    const found: string[] = [];
    for (const { source, quote } of citations) {
      const doc = Object.hasOwn(sources, source) ? sources[source] : undefined;
      if (doc === undefined) problems.push(`missing source "${source}"`);
      else if (!norm(doc).includes(norm(quote))) problems.push(`quote not in "${source}"`);
      else found.push(norm(quote));
    }
    const covered = new Set(found.flatMap((q) => q.match(NUMBER) ?? []));
    const missing = [...new Set(norm(text).match(NUMBER) ?? [])].filter((n) => !covered.has(n));
    for (const n of missing) problems.push(`number ${n} is in no quote`);
    return { sentence, supported: found.length > 0 && missing.length === 0, problems };
  });
}
