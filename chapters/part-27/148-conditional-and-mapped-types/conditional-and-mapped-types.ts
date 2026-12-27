/**
 * Types computed from other types: a route string becomes the shape of the
 * values it needs, and an object type becomes the shape of its getters.
 */

/** The `:name` segments of a route, as a union. A name runs to the next slash. */
export type ParamNames<Path extends string> = Path extends `${string}:${infer Tail}`
  ? Tail extends `${infer Name}/${infer Rest}`
    ? Name | ParamNames<Rest>
    : Tail
  : never;

type Values = Record<string, string | number>;

/** What follows the path in a call: nothing, or exactly the named values. */
export type PathArgs<Path extends string> = string extends Path
  ? [params?: Values]
  : [ParamNames<Path>] extends [never]
    ? []
    : [params: Record<ParamNames<Path>, string | number>];

const fill = (path: string, params: Values): string =>
  path.replace(/:([^/]+)/g, (_, name: string) => {
    const value = String(params[name]);
    // Encoding leaves dots alone, and the URL parser reads "." and ".." as directions.
    if (value === "." || value === "..") throw new RangeError(`${name} cannot be "${value}"`);
    return encodeURIComponent(value);
  });

/** Any path and any values. The compiler checks neither against the other. */
export function buildPathLoose(path: string, params: Values = {}): string {
  return fill(path, params);
}

/** The path's own text decides what else the call must pass. */
export function buildPath<Path extends string>(path: Path, ...args: PathArgs<Path>): string {
  return fill(path, (args[0] ?? {}) as Values);
}

/** Distributes: a union goes through one member at a time. */
export type ToArray<T> = T extends unknown ? T[] : never;

/** The brackets stop distribution: the union is tested as one type. */
export type ToArrayOfAll<T> = [T] extends [unknown] ? T[] : never;

export type IsNever<T> = [T] extends [never] ? true : false;

/** Wrong: `never` is the empty union, so there is nothing to distribute over. */
export type IsNeverNaive<T> = T extends never ? true : false;

/** Key remapping: `name` becomes `getName`, with that property's own type. */
export type Getters<T> = {
  readonly [K in keyof T & string as `get${Capitalize<K>}`]: () => T[K];
};

export function getters<T extends object>(source: T): Getters<T> {
  const entries = Object.keys(source).map((key) => [
    `get${key.charAt(0).toUpperCase()}${key.slice(1)}`,
    () => source[key as keyof T],
  ]);
  return Object.fromEntries(entries) as Getters<T>;
}
