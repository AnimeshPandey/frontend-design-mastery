export type Doc = { id: string; tenant: string; groups: string[]; vector: number[] };
export type User = { tenant: string; groups: string[] };

const dot = (a: number[], b: number[]) => a.reduce((sum, x, i) => sum + x * b[i]!, 0);
export const similarity = (a: number[], b: number[]) => dot(a, b) / Math.sqrt(dot(a, a) * dot(b, b));

export const canRead = (user: User, doc: Doc) =>
  doc.tenant === user.tenant && doc.groups.some((g) => user.groups.includes(g));

export const rank = (docs: Doc[], query: number[]) =>
  [...docs].sort((x, y) => similarity(y.vector, query) - similarity(x.vector, query));

export const filterAfter = (docs: Doc[], user: User, query: number[], k: number) =>
  rank(docs, query).slice(0, k).filter((doc) => canRead(user, doc));

export const filterFirst = (docs: Doc[], user: User, query: number[], k: number) =>
  rank(docs.filter((doc) => canRead(user, doc)), query).slice(0, k);

// Two users with the same scope may read the same documents, so they may share a cached answer.
export const scopeKey = (user: User) => JSON.stringify([user.tenant, [...user.groups].sort()]);

export function createCache() {
  const entries = new Map<string, string>();
  return (key: string, make: () => string) => {
    const found = entries.get(key);
    if (found !== undefined) return found;
    const made = make();
    entries.set(key, made);
    return made;
  };
}

// The index holds a copy of the permissions. Before anything reaches the model, ask the source again.
export const confirm = (hits: Doc[], user: User, source: Map<string, Doc>) =>
  hits.filter((hit) => {
    const current = source.get(hit.id);
    return current !== undefined && canRead(user, current);
  });

export function searchInBatches(
  docs: Doc[],
  user: User,
  query: number[],
  { k, batch, budget }: { k: number; batch: number; budget: number },
) {
  const ranked = rank(docs, query);
  const hits: Doc[] = [];
  let scanned = 0;
  while (hits.length < k && scanned < ranked.length && scanned < budget) {
    const next = ranked.slice(scanned, Math.min(scanned + batch, budget));
    scanned += next.length;
    hits.push(...next.filter((d) => canRead(user, d)));
  }
  return { hits: hits.slice(0, k), scanned, complete: hits.length >= k || scanned >= ranked.length };
}

export function createSourceCache() {
  const entries = new Map<string, { answer: string; docIds: string[] }>();
  return {
    set(key: string, answer: string, docIds: string[]) {
      entries.set(key, { answer, docIds });
    },
    get: (key: string) => entries.get(key)?.answer,
    forget(docId: string) {
      let removed = 0;
      for (const [key, entry] of entries) {
        if (!entry.docIds.includes(docId)) continue;
        entries.delete(key);
        removed++;
      }
      return removed;
    },
  };
}
