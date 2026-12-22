import type { Rng } from "../../../lib/rng.js";

export type Person = { losesAll: boolean; forgets: boolean; weak: boolean; prf: boolean; findsKey: boolean; providerLost: boolean };

// Over two years, 12% lose or replace every device at once; 25% of them forget a backup password and 40% cannot find
// a printed key; 30% of passwords fall to offline guessing; 80% of passkeys support PRF; 5% also lose the passkey's account.
export function people(rng: Rng, n: number): Person[] {
  return Array.from({ length: n }, () => ({
    losesAll: rng.next() < 0.12,
    forgets: rng.next() < 0.25,
    weak: rng.next() < 0.3,
    prf: rng.next() < 0.8,
    findsKey: rng.next() < 0.6,
    providerLost: rng.next() < 0.05,
  }));
}

export const RECOVERY = [
  { how: "no backup; keys live only on the person's devices", mode: "none", serverReads: false },
  { how: "the server keeps a copy of each key", mode: "server", serverReads: true },
  { how: "a backup encrypted with a key derived from a password", mode: "password", serverReads: false },
  { how: "a backup wrapped by a passkey's PRF output; a printed key where PRF is missing", mode: "passkey", serverReads: false },
] as const;
export type Recovery = (typeof RECOVERY)[number];

export function recover(ps: Person[], p: Recovery) {
  let lost = 0;
  let exposed = 0;
  for (const x of ps) {
    if (p.mode === "none" && x.losesAll) lost++;
    if (p.mode === "server") exposed++;
    if (p.mode === "password") {
      if (x.losesAll && x.forgets) lost++;
      if (x.weak) exposed++;
    }
    if (p.mode === "passkey" && x.losesAll && (x.prf ? x.providerLost : !x.findsKey)) lost++;
  }
  return { lost, exposed, serverReads: p.serverReads };
}

export const YEAR = 365;

export type Group = { size: number; removals: number[]; theft: number | null; update: number };

// Groups of 3 to 5,000 members (log-uniform); a quarter of members leave each year on random days; each member posts
// 0.1 messages a day; in 10% of groups one member's device keys are stolen unnoticed; weekly updates land 0-7 days later.
export function groups(rng: Rng, n: number): Group[] {
  return Array.from({ length: n }, () => {
    const size = Math.round(3 * (5_000 / 3) ** rng.next());
    const removals = Array.from({ length: Math.round(size / 4) }, () => YEAR * rng.next());
    const stolen = rng.next() < 0.1;
    const day = YEAR * rng.next();
    return { size, removals, theft: stolen ? day : null, update: 7 * rng.next() };
  });
}

export const MEMBERSHIP = [
  { how: "one shared key, never rotated", mode: "never" },
  { how: "a new key on each removal, encrypted to every remaining member", mode: "pairwise" },
  { how: "a ratchet tree as in MLS, updated on each removal", mode: "tree" },
  { how: "the same tree, with every member updating its own keys weekly", mode: "weekly" },
] as const;
export type Membership = (typeof MEMBERSHIP)[number];

const perDay = (g: Group) => 0.1 * g.size;
export const perRemoval = (size: number, mode: Membership["mode"]) => (mode === "never" ? 0 : mode === "pairwise" ? size - 1 : Math.ceil(Math.log2(size)));

export function membership(gs: Group[], p: Membership) {
  let encryptions = 0;
  let afterRemoval = 0;
  let afterTheft = 0;
  let removed = 0;
  for (const g of gs) {
    removed += g.removals.length;
    encryptions += g.removals.length * perRemoval(g.size, p.mode);
    if (p.mode === "weekly") encryptions += g.size * 52 * Math.ceil(Math.log2(g.size));
    if (p.mode === "never") for (const d of g.removals) afterRemoval += perDay(g) * (YEAR - d);
    if (g.theft !== null) afterTheft += perDay(g) * (p.mode === "weekly" ? Math.min(g.update, YEAR - g.theft) : YEAR - g.theft);
  }
  return { largest: perRemoval(5_000, p.mode), encryptions: encryptions / gs.length, afterRemoval: afterRemoval / removed, afterTheft: afterTheft / Math.max(1, gs.filter((g) => g.theft !== null).length) };
}

export type Library = { docs: number };

// 100 to 100,000 documents per person (log-uniform).
export function libraries(rng: Rng, n: number): Library[] {
  return Array.from({ length: n }, () => ({ docs: Math.round(100 * 1_000 ** rng.next()) }));
}

export const SEARCH = [
  { how: "the server indexes plaintext", mode: "server", serverReads: true },
  { how: "search only what this device has opened", mode: "opened", serverReads: false },
  { how: "a worker downloads, decrypts and indexes everything", mode: "rebuild", serverReads: false },
  { how: "devices share an encrypted index, synced like a document", mode: "shared", serverReads: false },
] as const;
export type Search = (typeof SEARCH)[number];

// A new device indexes 40 documents a second; a shared index is 2 KB per document over a 5 MB/s link;
// in the first hour a person opens 10 documents.
export function minutesToSearch(l: Library, mode: Search["mode"]) {
  if (mode === "server") return 0;
  if (mode === "opened") return Infinity;
  return mode === "rebuild" ? l.docs / 40 / 60 : (l.docs * 2) / 5_000 / 60;
}

export function search(ls: Library[], p: Search) {
  const minutes = ls.map((l) => minutesToSearch(l, p.mode)).sort((a, b) => a - b);
  const firstHour = ls.reduce((s, l) => {
    const m = minutesToSearch(l, p.mode);
    return s + (m <= 60 ? 1 : p.mode === "opened" ? Math.min(10, l.docs) / l.docs : 60 / m);
  }, 0);
  return { serverReads: p.serverReads, median: minutes[Math.floor(minutes.length / 2)]!, p95: minutes[Math.floor(minutes.length * 0.95)]!, firstHour: (firstHour / ls.length) * 100 };
}
