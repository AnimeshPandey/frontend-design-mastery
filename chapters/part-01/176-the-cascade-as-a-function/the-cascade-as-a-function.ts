/** Which declaration wins for one property on one element: the CSS cascade sort, step by step. */

/** Counts of IDs, then classes, attributes and pseudo-classes, then types and pseudo-elements. */
export type Specificity = [ids: number, classes: number, types: number];

export interface Declaration {
  name: string;
  important?: boolean;
  /** Written in the element's style attribute. */
  inline?: boolean;
  /** The value that a running CSS animation gives the property. */
  animation?: boolean;
  /** A cascade layer such as "base" or "base.reset". Leave out for unlayered styles. */
  layer?: string;
  specificity?: Specificity;
  /** Generations from the @scope root down to the element. Leave out without @scope. */
  hops?: number;
}

export interface Sheet {
  /** Layer names in the order the style sheet first declares them. */
  layers?: string[];
  /** In order of appearance. */
  declarations: Declaration[];
}

export type Step = "importance" | "style attribute" | "layer" | "specificity" | "scope proximity" | "order";

const compareLists = (a: number[], b: number[]): number => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const [x, y] = [a[i] ?? 0, b[i] ?? 0];
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
};

/** Every layer name with its parents, in the order of first declaration. */
function declared(layers: readonly string[]): string[] {
  const names: string[] = [];
  for (const layer of layers) {
    const parts = layer.split(".");
    for (let i = 1; i <= parts.length; i++) {
      const name = parts.slice(0, i).join(".");
      if (!names.includes(name)) names.push(name);
    }
  }
  return names;
}

/**
 * One number for each level of the layer. The last is Infinity, because styles that sit
 * directly in a layer (or in no layer) count as a final layer after all of its sublayers.
 */
function layerRank(layer: string | undefined, names: string[]): number[] {
  const parts = layer ? layer.split(".") : [];
  return [...parts.map((_, i) => names.indexOf(parts.slice(0, i + 1).join("."))), Number.POSITIVE_INFINITY];
}

const originRank = (d: Declaration): number => (d.animation ? 1 : d.important ? 2 : 0);

/** Positive if `a` beats `b`, with the step that decided it. `later` says that `a` comes after `b`. */
export function compare(a: Declaration, b: Declaration, layers: readonly string[], later: boolean): [number, Step] {
  const origin = originRank(a) - originRank(b);
  if (origin) return [origin, "importance"];
  const inline = Number(a.inline ?? false) - Number(b.inline ?? false);
  if (inline) return [inline, "style attribute"];
  const names = declared(layers);
  const layer = compareLists(layerRank(a.layer, names), layerRank(b.layer, names));
  // Importance turns the layer order around: the earliest layer wins.
  if (layer) return [a.important ? -layer : layer, "layer"];
  const specificity = compareLists(a.specificity ?? [0, 0, 0], b.specificity ?? [0, 0, 0]);
  if (specificity) return [specificity, "specificity"];
  const [near, far] = [a.hops ?? Number.POSITIVE_INFINITY, b.hops ?? Number.POSITIVE_INFINITY];
  if (near !== far) return [near < far ? 1 : -1, "scope proximity"];
  return [later ? 1 : -1, "order"];
}

export function winner(sheet: Sheet): Declaration | undefined {
  let best: Declaration | undefined;
  for (const d of sheet.declarations) if (!best || compare(d, best, sheet.layers ?? [], true)[0] > 0) best = d;
  return best;
}

/** The step at which the named declaration lost to the winner. Undefined if it won. */
export function lostAt(sheet: Sheet, name: string): Step | undefined {
  const top = winner(sheet);
  const mine = sheet.declarations.find((d) => d.name === name);
  if (!mine) throw new RangeError(`no declaration named ${name}`);
  if (!top || mine === top) return undefined;
  const later = sheet.declarations.indexOf(top) > sheet.declarations.indexOf(mine);
  return compare(top, mine, sheet.layers ?? [], later)[1];
}

/** The specificity of one complex selector. */
export function specificityOf(selector: string): Specificity {
  const total: Specificity = [0, 0, 0];
  let at = 0;
  const add = (s: Specificity) => s.forEach((n, i) => (total[i] = total[i]! + n));
  const word = () => {
    // Escapes such as \32 and letters outside ASCII are part of the name.
    const found = /^(?:\\[0-9a-fA-F]{1,6}\s?|\\.|[-\w]|[^\x00-\x7F])*/.exec(selector.slice(at))![0];
    at += found.length;
    return found;
  };
  /** The text inside the brackets that open here. */
  const inside = (open: string, close: string) => {
    const start = at + 1;
    let depth = 0;
    let quote = "";
    for (; at < selector.length; at++) {
      const c = selector[at]!;
      if (quote) quote = c === quote ? "" : quote;
      else if (c === '"' || c === "'") quote = c;
      else if (c === open) depth++;
      else if (c === close && --depth === 0) break;
    }
    return selector.slice(start, at++);
  };

  while (at < selector.length) {
    const c = selector[at]!;
    if (c === "#" || c === ".") {
      at++;
      word();
      total[c === "#" ? 0 : 1]++;
    } else if (c === "[") {
      inside("[", "]");
      total[1]++;
    } else if (c === ":") {
      at++;
      const element = selector[at] === ":";
      if (element) at++;
      const name = word().toLowerCase();
      const args = selector[at] === "(" ? inside("(", ")") : "";
      if (element || ["before", "after", "first-line", "first-letter"].includes(name)) total[2]++;
      else if (name === "is" || name === "not" || name === "has") add(highest(args));
      else if (name !== "where") {
        total[1]++;
        const of = name === "nth-child" || name === "nth-last-child" ? args.split(/\sof\s/)[1] : undefined;
        if (of) add(highest(of));
        // :host(.a) counts as a pseudo-class plus its argument.
        if (args && (name === "host" || name === "host-context")) add(highest(args));
      }
    } else if (/[-\w\\]|[^\x00-\x7F]/.test(c)) {
      word();
      total[2]++;
    } else at++; // a combinator, a space, * or &
  }
  return total;
}

/** The highest specificity in a selector list. */
function highest(list: string): Specificity {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i <= list.length; i++) {
    const c = list[i];
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (i === list.length || (c === "," && depth === 0)) {
      parts.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  return parts.map(specificityOf).sort((a, b) => compareLists(b, a))[0] ?? [0, 0, 0];
}

/** Every declaration name, from the winner down. */
export function ranking(sheet: Sheet): string[] {
  const layers = sheet.layers ?? [];
  return sheet.declarations
    .map((d, at) => ({ d, at }))
    .sort((a, b) => compare(b.d, a.d, layers, b.at > a.at)[0])
    .map(({ d }) => d.name);
}

/** Important declarations that can lose the !important and leave the same winner. */
export function pointlessImportant(sheet: Sheet): string[] {
  const top = winner(sheet)?.name;
  return sheet.declarations
    .map((d, at) => ({ d, at }))
    .filter(({ d, at }) => {
      if (!d.important) return false;
      const without = sheet.declarations.map((other, i) => (i === at ? { ...other, important: false } : other));
      return winner({ ...sheet, declarations: without })?.name === top;
    })
    .map(({ d }) => d.name);
}
