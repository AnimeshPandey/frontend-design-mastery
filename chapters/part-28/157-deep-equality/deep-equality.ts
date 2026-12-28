/** Say whether two values have the same content. */

/** The short answer: compare the text. */
export function jsonEqual(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** The second short answer: every key of the first is equal in the second. */
export function loopEqual(a: any, b: any): boolean {
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return a === b;
  return Object.keys(a).every((key) => loopEqual(a[key], b[key]));
}

export function deepEqual(a: unknown, b: unknown): boolean {
  // Object.is: NaN equals NaN, and -0 does not equal 0.
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;

  if (a instanceof Date) return Object.is(a.getTime(), (b as Date).getTime());
  if (a instanceof RegExp) return String(a) === String(b);
  if (a instanceof Set) {
    const other = b as Set<unknown>;
    return a.size === other.size && [...a].every((item) => other.has(item));
  }
  if (a instanceof Map) {
    const other = b as Map<unknown, unknown>;
    return a.size === other.size && [...a].every(([k, v]) => other.has(k) && deepEqual(v, other.get(k)));
  }
  if (Array.isArray(a) && a.length !== (b as unknown[]).length) return false;

  const keys = Object.keys(a);
  // The same number of keys, and each of ours is really one of theirs.
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.prototype.propertyIsEnumerable.call(b, key) && deepEqual((a as any)[key], (b as any)[key]))
  );
}

/** The path to the first difference between two values, or null when `deepEqual` would say they match. */
export function firstDifference(a: unknown, b: unknown, path = "value"): string | null {
  if (Object.is(a, b)) return null;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return path;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return path;
  // Walk into arrays and plain objects. Other types are compared whole.
  if (!Array.isArray(a) && Object.getPrototypeOf(a) !== Object.prototype) return deepEqual(a, b) ? null : path;
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const at = Array.isArray(a) ? `${path}[${key}]` : `${path}.${key}`;
    const listed = Object.prototype.propertyIsEnumerable;
    if (!listed.call(a, key) || !listed.call(b, key)) return at;
    const found = firstDifference((a as any)[key], (b as any)[key], at);
    if (found) return found;
  }
  if (Array.isArray(a) && a.length !== (b as unknown[]).length) return `${path}.length`;
  return null;
}



export function equalCyclic(a: unknown, b: unknown, seen = new Map<object, Set<object>>()): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;
  // A pair already on the way down is assumed equal; any difference shows elsewhere.
  if (seen.get(a)?.has(b)) return true;
  if (!seen.has(a)) seen.set(a, new Set());
  seen.get(a)!.add(b);
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && equalCyclic((a as any)[key], (b as any)[key], seen))
  );
}

export function equalSets(a: Set<unknown>, b: Set<unknown>): boolean {
  if (a.size !== b.size) return false;
  const left = [...b];
  return [...a].every((item) => {
    const i = left.findIndex((other) => deepEqual(item, other));
    if (i < 0) return false;
    left.splice(i, 1);
    return true;
  });
}
