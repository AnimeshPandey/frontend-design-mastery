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
