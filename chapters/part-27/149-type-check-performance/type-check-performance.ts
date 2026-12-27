/**
 * Reading what the compiler spends, and small programs that spend it in the
 * three usual ways: checking declarations you did not write, multiplying
 * unions and recursing in types.
 */

export type Diagnostics = { files: number; types: number; instantiations: number };

/** `tsc --extendedDiagnostics` prints one `Name:   value` per line. */
export function readDiagnostics(output: string): Diagnostics {
  const read = (name: string): number => {
    const found = new RegExp(`^${name}:\\s+(\\d+)`, "m").exec(output);
    if (!found) throw new Error(`no "${name}" line: run tsc with --extendedDiagnostics`);
    return Number(found[1]);
  };
  return { files: read("Files"), types: read("Types"), instantiations: read("Instantiations") };
}

/** The parts of a product code. A union of every combination grows as their product. */
export const COLOURS = ["red", "green", "blue"] as const;
export const SIZES = ["s", "m", "l"] as const;

/** A template type over unions has one member for every combination. */
export const combinations = (sizes: readonly number[]): number => sizes.reduce((all, size) => all * size, 1);

const literals = (prefix: string, count: number): string =>
  Array.from({ length: count }, (_, i) => `"${prefix}${i}"`).join(" | ");

/** Three unions of `n` literals, joined by a template type. */
export function templateProgram(n: number): string {
  return [
    `type A = ${literals("a", n)};`,
    `type B = ${literals("b", n)};`,
    `type C = ${literals("c", n)};`,
    'export const sku: `${A}-${B}-${C}` = "a0-b0-c0";',
    "",
  ].join("\n");
}

/** `wrapped` does more work with the recursive result; `tail` returns it as is. */
export function recursionProgram(depth: number, style: "tail" | "wrapped"): string {
  const next = 'R<N, [...A, "x"]>';
  const body =
    style === "tail"
      ? `A["length"] extends N ? A : ${next}`
      : `A["length"] extends N ? [] : ["x", ...${next}]`;
  return `type R<N extends number, A extends string[] = []> = ${body};\nexport const length: R<${depth}>["length"] = ${depth};\n`;
}

const FORM = [
  "type Field<T> = { value: T; error: string | null; touched: boolean };",
  "type Form<T> = { [K in keyof T]: Field<T[K]> } & { submit(): Promise<T> };",
  "declare function form<T>(initial: T): Form<T>;",
];
const BLANK = '{ street: "", city: "", zip: "", country: { code: "", name: "" } }';

/** The same two forms, with the shape left to inference or given a name. */
export function formProgram(style: "inferred" | "named"): string {
  const make =
    style === "inferred"
      ? [`export const address = () => form(${BLANK});`, "export const profile = () => ({ home: address(), work: address() });"]
      : [
          "export interface Address { street: string; city: string; zip: string; country: { code: string; name: string } }",
          `export const address = (): Form<Address> => form<Address>(${BLANK});`,
          "export interface Profile { home: Form<Address>; work: Form<Address> }",
          "export const profile = (): Profile => ({ home: address(), work: address() });",
        ];
  return [...FORM, ...make, ""].join("\n");
}

export type Repeat<
  S extends string,
  N extends number,
  Done extends string = "",
  Count extends unknown[] = [],
> = number extends N
  ? string
  : Count["length"] extends N
    ? Done
    : Repeat<S, N, `${Done}${S}`, [...Count, unknown]>;

export function repeat<S extends string, N extends number>(text: S, count: N): Repeat<S, N> {
  return text.repeat(count) as Repeat<S, N>;
}

export type Sku = string & { readonly __brand: "Sku" };

export function parseSku(text: string): Sku | undefined {
  const [colour = "", size = "", ...rest] = text.split("-");
  const known =
    rest.length === 0 &&
    (COLOURS as readonly string[]).includes(colour) &&
    (SIZES as readonly string[]).includes(size);
  return known ? (text as Sku) : undefined;
}
