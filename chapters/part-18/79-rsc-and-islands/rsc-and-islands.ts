import type { Rng } from "../../../lib/rng.js";

export type Component = { name: string; nodes: number; codeKB: number; propsKB: number; interactive: boolean; children: Component[] };

const c = (name: string, nodes: number, codeKB: number, propsKB: number, interactive: boolean, children: Component[] = []): Component => ({ name, nodes, codeKB, propsKB, interactive, children });

export const PAGE: Component = c("layout", 20, 5, 1, false, [
  c("header", 30, 8, 2, false, [c("search box", 15, 14, 1, true)]),
  c("product gallery", 40, 22, 10, true),
  c("product description", 300, 12, 30, false),
  c("specifications", 250, 10, 25, false),
  c("add to cart", 20, 9, 1, true),
  c("reviews", 400, 18, 60, false, [c("review filter", 25, 7, 2, true)]),
  c("recommendations carousel", 60, 16, 20, true),
  c("footer", 60, 6, 3, false),
]);

export const RUNTIME_KB = { framework: 45, islands: 4 };
export const PAYLOAD_KB_PER_SERVER_NODE = 0.06;
export const PARSE_MS_PER_KB = 0.8;
export const HYDRATE_MS_PER_NODE = 0.15;

const all = (n: Component): Component[] => [n, ...n.children.flatMap(all)];
const islandsOf = (n: Component): Component[] => (n.interactive ? [n] : n.children.flatMap(islandsOf));

export type Strategy = "full hydration" | "islands" | "server components";

export function cost(page: Component, strategy: Strategy) {
  const everything = all(page);
  const client = islandsOf(page).flatMap(all);
  const clientNames = new Set(client.map((x) => x.name));
  const server = everything.filter((x) => !clientNames.has(x.name));
  const sum = (xs: Component[], k: "nodes" | "codeKB" | "propsKB") => xs.reduce((a, x) => a + x[k], 0);
  const islandProps = sum(islandsOf(page), "propsKB");
  const js =
    strategy === "full hydration"
      ? RUNTIME_KB.framework + sum(everything, "codeKB") + sum(everything, "propsKB")
      : strategy === "islands"
        ? RUNTIME_KB.islands + sum(client, "codeKB") + islandProps
        : RUNTIME_KB.framework + sum(client, "codeKB") + islandProps + sum(server, "nodes") * PAYLOAD_KB_PER_SERVER_NODE;
  const hydrated = strategy === "full hydration" ? sum(everything, "nodes") : sum(client, "nodes");
  return { js, hydrated, mainMs: js * PARSE_MS_PER_KB + hydrated * HYDRATE_MS_PER_NODE };
}

export function randomPage(rng: Rng, depth = 3): Component {
  const kids = depth === 0 ? [] : Array.from({ length: rng.int(0, 4) }, () => randomPage(rng, depth - 1));
  return c(`n${rng.int(0, 1e9)}`, rng.int(1, 200), rng.int(1, 20), rng.int(0, 30), rng.next() < 0.25, kids);
}

export function findUnserializable(value: unknown, path = "props"): string[] {
  if (value === null || ["string", "number", "boolean", "undefined", "bigint"].includes(typeof value)) return [];
  if (typeof value === "function") return [`${path}: function`];
  if (typeof value === "symbol") return Symbol.keyFor(value) === undefined ? [`${path}: symbol`] : [];
  if (value instanceof Date) return [];
  if (Array.isArray(value)) return value.flatMap((v, i) => findUnserializable(v, `${path}[${i}]`));
  if (value instanceof Map) return [...value.entries()].flatMap(([k, v]) => [...findUnserializable(k, `${path}.key`), ...findUnserializable(v, `${path}.get(${String(k)})`)]);
  if (value instanceof Set) return [...value].flatMap((v, i) => findUnserializable(v, `${path}.set[${i}]`));
  const proto = Object.getPrototypeOf(value);
  if (proto === null) return [`${path}: null-prototype object`];
  if (proto !== Object.prototype) return [`${path}: ${proto.constructor?.name ?? "class"} instance`];
  return Object.entries(value as Record<string, unknown>).flatMap(([k, v]) => findUnserializable(v, `${path}.${k}`));
}

export type Boundary = { name: string; dataMs: number };

export function streaming(shellMs: number, boundaries: Boundary[], stream: boolean) {
  const slowest = Math.max(shellMs, ...boundaries.map((b) => b.dataMs));
  return [{ name: "shell", at: stream ? shellMs : slowest }, ...boundaries.map((b) => ({ name: b.name, at: stream ? Math.max(shellMs, b.dataMs) : slowest }))];
}

type SlotNode = { id: string; codeKB: number; interactive: boolean; slot?: boolean; children: SlotNode[] };

export function placeBoundaries(tree: SlotNode) {
  const boundaries: string[] = [];
  let clientKB = 0;
  const walk = (node: SlotNode, inClient: boolean) => {
    let client = inClient && !node.slot;
    if (!client && node.interactive) {
      boundaries.push(node.id);
      client = true;
    }
    if (client) clientKB += node.codeKB;
    for (const child of node.children) walk(child, client);
  };
  walk(tree, false);
  return { boundaries, clientKB };
}

export function streamOrder(shellMs: number, boundaries: { id: string; parent: string | null; readyMs: number }[]) {
  const at = new Map<string, number>([["shell", shellMs]]);
  const resolve = (id: string): number => {
    const known = at.get(id);
    if (known !== undefined) return known;
    const b = boundaries.find((x) => x.id === id)!;
    const t = Math.max(b.readyMs, resolve(b.parent ?? "shell"));
    at.set(id, t);
    return t;
  };
  const depth = (id: string): number => {
    const b = boundaries.find((x) => x.id === id);
    return b?.parent ? 1 + depth(b.parent) : 0;
  };
  return [{ id: "shell", at: shellMs }, ...boundaries.map((b) => ({ id: b.id, at: resolve(b.id) })).sort((a, b) => a.at - b.at || depth(a.id) - depth(b.id))];
}
