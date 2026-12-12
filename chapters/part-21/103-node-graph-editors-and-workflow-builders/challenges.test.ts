import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

const portTypes = {
  webhook: { inputs: {}, outputs: { body: "object" } },
  extract: { inputs: { data: { type: "object", required: true } }, outputs: { email: "string", total: "number" } },
  format: { inputs: { value: { type: "number", required: true } }, outputs: { text: "string" } },
  send: { inputs: { to: { type: "string", required: true }, body: { type: "string", required: true } }, outputs: { sent: "boolean" } },
  merge: { inputs: { items: { type: "any", many: true } }, outputs: { list: "list" } },
  pass: { inputs: { in: { type: "any" } }, outputs: { out: "any" } },
};
const nodes = [{ id: "hook", type: "webhook" }, { id: "parse", type: "extract" }, { id: "fmt", type: "format" }, { id: "mail", type: "send" }];
const e = (a: string, b: string) => ({ from: { node: a.split(".")[0]!, port: a.split(".")[1]! }, to: { node: b.split(".")[0]!, port: b.split(".")[1]! } });

describe("Challenge 1 — validate a workflow graph", () => {
  it("accepts a valid graph and reports port problems in a fixed order", async () => {
    // @ts-expect-error challenge
    const { validateGraph } = await import("./node-graph-editors-and-workflow-builders.js");
    expect(validateGraph(nodes, [e("hook.body", "parse.data"), e("parse.total", "fmt.value"), e("parse.email", "mail.to"), e("fmt.text", "mail.body")], portTypes)).toEqual([]);
    const broken = [e("hook.body", "parse.data"), e("parse.email", "fmt.value"), e("parse.email", "mail.to"), e("fmt.text", "mail.to"), e("parse.total", "mail.subject"), e("ghost.out", "fmt.value")];
    expect(validateGraph(nodes, broken, portTypes)).toEqual([
      { kind: "unknown-port", edge: 4 },
      { kind: "unknown-port", edge: 5 },
      { kind: "type-mismatch", edge: 1, from: "string", to: "number" },
      { kind: "too-many", node: "mail", port: "to" },
      { kind: "missing-input", node: "mail", port: "body" },
    ]);
  });

  it("lets any match every type, allows many inputs where declared, and reports each loop once", async () => {
    // @ts-expect-error challenge
    const { validateGraph } = await import("./node-graph-editors-and-workflow-builders.js");
    const ns = ["p1", "p2", "p3", "p4", "p5", "m"].map((id) => ({ id, type: id === "m" ? "merge" : "pass" }));
    const es = [e("p1.out", "p2.in"), e("p2.out", "p3.in"), e("p3.out", "p1.in"), e("p4.out", "p4.in"), e("p3.out", "p5.in"), e("p5.out", "m.items"), e("p4.out", "m.items")];
    expect(validateGraph(ns, es, portTypes)).toEqual([
      { kind: "cycle", nodes: ["p1", "p2", "p3"] },
      { kind: "cycle", nodes: ["p4"] },
    ]);
  });
});

const count = (layers: string[][], edges: [string, string][]) => {
  const at = new Map(layers.flatMap((l) => l.map((n, i) => [n, i] as const)));
  let n = 0;
  for (let i = 0; i < edges.length; i++)
    for (let j = i + 1; j < edges.length; j++) {
      const [a, b] = edges[i]!;
      const [c, d] = edges[j]!;
      if (layers.findIndex((l) => l.includes(a)) === layers.findIndex((l) => l.includes(c)) && (at.get(a)! - at.get(c)!) * (at.get(b)! - at.get(d)!) < 0) n++;
    }
  return n;
};

describe("Challenge 2 — fewer crossings with the barycenter heuristic", () => {
  it("sweeps down and up, keeping the best ordering", async () => {
    // @ts-expect-error challenge
    const { crossings } = await import("./node-graph-editors-and-workflow-builders.js");
    expect(crossings([["a", "b", "c"], ["d", "e", "f"]], [["a", "f"], ["b", "e"], ["c", "d"]])).toEqual({ before: 3, after: 0, layers: [["a", "b", "c"], ["f", "e", "d"]] });
    const layers = [["a", "b"], ["c", "d", "e"], ["f", "g"]];
    const edges: [string, string][] = [["a", "e"], ["b", "c"], ["b", "d"], ["c", "g"], ["e", "f"], ["d", "f"]];
    expect(crossings(layers, edges)).toEqual({ before: 4, after: 0, layers: [["a", "b"], ["e", "d", "c"], ["f", "g"]] });
    expect(layers[1]).toEqual(["c", "d", "e"]);
  });

  it("never makes a drawing worse and only reorders within a layer", async () => {
    // @ts-expect-error challenge
    const { crossings } = await import("./node-graph-editors-and-workflow-builders.js");
    for (let seed = 0; seed < 30; seed++) {
      const rng = mulberry32(seed);
      const layers = Array.from({ length: 5 }, (_, l) => Array.from({ length: 3 + Math.floor(rng.next() * 5) }, (_, i) => `n${l}-${i}`));
      const edges: [string, string][] = [];
      for (let l = 0; l < 4; l++) for (const v of layers[l + 1]!) for (const u of layers[l]!) if (rng.next() < 0.35) edges.push([u, v]);
      const r = crossings(layers, edges);
      expect(r.before).toBe(count(layers, edges));
      expect(r.after).toBe(count(r.layers, edges));
      expect(r.after).toBeLessThanOrEqual(r.before);
      r.layers.forEach((l: string[], i: number) => expect([...l].sort()).toEqual([...layers[i]!].sort()));
    }
  });
});
