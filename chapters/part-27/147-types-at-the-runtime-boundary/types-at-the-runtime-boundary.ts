/**
 * Types are erased before the program runs, so they cannot check what a server
 * sends. A schema is a value that does the check, and the type is derived from
 * it, so the two cannot drift apart.
 *
 * No imports: the demo hands this file to the compiler on its own.
 */

export class ParseError extends Error {
  constructor(readonly path: string, expected: string, value: unknown) {
    super(`${path}: expected ${expected}, got ${value === null ? "null" : Array.isArray(value) ? "array" : typeof value}`);
    this.name = "ParseError";
  }
}

export type Schema<T> = { parse(value: unknown, path?: string): T };
export type Infer<S> = S extends Schema<infer T> ? T : never;

export const string: Schema<string> = {
  parse(value, path = "$") {
    if (typeof value !== "string") throw new ParseError(path, "string", value);
    return value;
  },
};

export const number: Schema<number> = {
  parse(value, path = "$") {
    if (typeof value !== "number" || !Number.isFinite(value)) throw new ParseError(path, "finite number", value);
    return value;
  },
};

export function array<T>(item: Schema<T>): Schema<T[]> {
  return {
    parse(value, path = "$") {
      if (!Array.isArray(value)) throw new ParseError(path, "array", value);
      return value.map((entry, i) => item.parse(entry, `${path}[${i}]`));
    },
  };
}

export function object<S extends Record<string, Schema<unknown>>>(shape: S): Schema<{ [K in keyof S]: Infer<S[K]> }> {
  return {
    parse(value, path = "$") {
      if (typeof value !== "object" || value === null || Array.isArray(value)) throw new ParseError(path, "object", value);
      const out: Record<string, unknown> = {};
      for (const [key, schema] of Object.entries(shape)) {
        out[key] = schema.parse((value as Record<string, unknown>)[key], `${path}.${key}`);
      }
      return out as { [K in keyof S]: Infer<S[K]> };
    },
  };
}

export const Order = object({
  id: string,
  total: number,
  items: array(object({ sku: string, qty: number })),
});
export type Order = Infer<typeof Order>;

/** `as` tells the compiler what to believe. Nothing is checked. */
export function readWithCast(json: string): Order {
  return JSON.parse(json) as Order;
}

export function readWithSchema(json: string): Order {
  return Order.parse(JSON.parse(json));
}

/** The code that trusts the type, some distance from the boundary. */
export function summary(order: Order): string {
  const units = order.items.reduce((sum, item) => sum + item.qty, 0);
  return `${units} units, ${order.total.toFixed(2)}`;
}

/* Challenge 1: undefined passes; anything else goes to the inner schema. */
export function optional<T>(schema: Schema<T>): Schema<T | undefined> {
  return { parse: (value, path = "$") => (value === undefined ? undefined : schema.parse(value, path)) };
}

/* Challenge 2: only validation failures become a result; bugs still throw. */
export function safeParse<T>(schema: Schema<T>, value: unknown): { ok: true; data: T } | { ok: false; path: string } {
  try {
    return { ok: true, data: schema.parse(value) };
  } catch (error) {
    if (error instanceof ParseError) return { ok: false, path: error.path };
    throw error;
  }
}
