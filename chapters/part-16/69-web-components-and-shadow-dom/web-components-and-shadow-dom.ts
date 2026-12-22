import type { Rng } from "../../../lib/rng.js";

export type El = { tag: string; classes: string[]; parent?: El; shadowRoot?: boolean; closed?: boolean };
export type Rule = { selector: string; props: string[] };

export function el(tag: string, classes: string[] = [], parent?: El): El {
  return { tag, classes, parent };
}

const matchesCompound = (e: El, compound: string) => {
  const [tag, ...classes] = compound.split(".");
  return (!tag || tag === "*" || tag === e.tag) && classes.every((c) => e.classes.includes(c));
};

// ponytail: descendant combinator and tag.class compounds only
export function matches(e: El, selector: string): boolean {
  const parts = selector.trim().split(/\s+/);
  if (!matchesCompound(e, parts.at(-1)!)) return false;
  let node = e.parent;
  for (let i = parts.length - 2; i >= 0; i--) {
    while (node && !matchesCompound(node, parts[i]!)) node = node.parent;
    if (!node) return false;
    node = node.parent;
  }
  return true;
}

export function inShadowTree(e: El): boolean {
  for (let n = e.parent; n; n = n.parent) if (n.shadowRoot) return true;
  return false;
}

export function pageRulesReaching(rules: Rule[], internals: El[]): Rule[] {
  return rules.filter((r) => internals.some((e) => !inShadowTree(e) && matches(e, r.selector)));
}

export const INHERITED = new Set(["color", "font-family", "font-size", "line-height", "letter-spacing", "direction", "visibility", "cursor"]);

export function inheritedFromHost(rules: Rule[], host: El): string[] {
  const out = new Set<string>();
  for (let n: El | undefined = host; n; n = n.parent) for (const r of rules) if (matches(n, r.selector)) for (const p of r.props) if (INHERITED.has(p)) out.add(p);
  return [...out].sort();
}

export type StyleStrategy = "style element per instance" | "one adopted stylesheet";

export function styleCost(strategy: StyleStrategy, instances: number, cssBytes: number): { sheets: number; bytes: number } {
  const sheets = strategy === "one adopted stylesheet" ? Math.min(1, instances) : instances;
  return { sheets, bytes: sheets * cssBytes };
}

export function assignSlots(children: Array<{ kind: "element" | "text"; slot?: string }>, slots: Array<{ name?: string }>) {
  const key = (name?: string) => name ?? "";
  const first = new Map<string, number>();
  slots.forEach((s, i) => first.has(key(s.name)) || first.set(key(s.name), i));
  const assigned: number[][] = slots.map(() => []);
  const unassigned: number[] = [];
  children.forEach((c, i) => {
    const target = first.get(c.kind === "text" ? "" : key(c.slot));
    if (target === undefined) unassigned.push(i);
    else assigned[target]!.push(i);
  });
  return { assigned, showsFallback: assigned.map((a) => a.length === 0), unassigned };
}

export function createControl(opts: { name: string; required: boolean; defaultValue: string }) {
  let value = opts.defaultValue;
  let custom = "";
  let disabled = false;
  const validity = () => {
    const valueMissing = opts.required && value === "";
    const customError = custom !== "";
    return { valueMissing, customError, valid: !valueMissing && !customError };
  };
  return {
    name: opts.name,
    value: () => value,
    setValue: (v: string) => void (value = v),
    setCustomValidity: (msg: string) => void (custom = msg),
    setDisabled: (d: boolean) => void (disabled = d),
    disabled: () => disabled,
    validity,
    reset: () => void (value = opts.defaultValue),
  };
}

export function createForm() {
  const controls: Array<ReturnType<typeof createControl>> = [];
  return {
    add: (c: ReturnType<typeof createControl>) => void controls.push(c),
    submit(): Array<[string, string]> | null {
      const live = controls.filter((c) => !c.disabled());
      if (live.some((c) => !c.validity().valid)) return null;
      return live.filter((c) => c.name).map((c) => [c.name, c.value()]);
    },
    reset: () => controls.forEach((c) => c.reset()),
  };
}


export const COMPOSED = { click: true, input: true, change: false } as const;
export type EventType = keyof typeof COMPOSED;
export type Control = "nav" | "day" | "input";
export type Interaction = { type: EventType; on: Control };

export const NAV_SHARE = 0.3;
export const DAY_SHARE = 0.5;
export const TYPED_DATE_KEYS = 10;

// Clicks on the month buttons and days; a typed date is a click, one input per key, then change on blur.
export function pickerSession(rng: Rng, interactions: number): Interaction[] {
  const out: Interaction[] = [];
  for (let i = 0; i < interactions; i++) {
    const r = rng.next();
    if (r < NAV_SHARE) out.push({ type: "click", on: "nav" });
    else if (r < NAV_SHARE + DAY_SHARE) out.push({ type: "click", on: "day" });
    else {
      out.push({ type: "click", on: "input" });
      for (let k = 0; k < TYPED_DATE_KEYS; k++) out.push({ type: "input", on: "input" });
      out.push({ type: "change", on: "input" });
    }
  }
  return out;
}

export type Read = "target" | "composedPath";

// What a listener on document reports: nothing if the event stops at a shadow root, else the retargeted node.
export function seenByDocument(target: El, type: EventType, read: Read): El | undefined {
  if (!COMPOSED[type] && inShadowTree(target)) return undefined;
  let seen = target;
  for (let n = target.parent; n; n = n.parent) if (n.shadowRoot && (read === "target" || n.closed)) seen = n;
  return seen;
}

const hostOf = (e: El) => {
  let n = e.parent;
  while (n && !n.shadowRoot) n = n.parent;
  return n;
};

export const TRACKING = [
  { how: "light DOM, event.target", root: "none", read: "target", redispatch: false },
  { how: "open shadow root, event.target", root: "open", read: "target", redispatch: false },
  { how: "open shadow root, composedPath()[0]", root: "open", read: "composedPath", redispatch: false },
  { how: "closed shadow root, composedPath()[0]", root: "closed", read: "composedPath", redispatch: false },
  { how: "open shadow root, host re-dispatches change", root: "open", read: "target", redispatch: true },
] as const;
export type Tracking = (typeof TRACKING)[number];

// controls must sit in a tree built with t.root.
export function track(controls: Record<Control, El>, session: Interaction[], t: Tracking) {
  let seen = 0;
  let named = 0;
  let commits = 0;
  for (const { type, on } of session) {
    const target = controls[on];
    const host = hostOf(target);
    const who = seenByDocument(target, type, t.read) ?? (t.redispatch && type === "change" && host ? seenByDocument(host, type, t.read) : undefined);
    if (!who) continue;
    seen++;
    if (who === target) named++;
    if (type === "change") commits++;
  }
  return { seen, named, commits };
}
