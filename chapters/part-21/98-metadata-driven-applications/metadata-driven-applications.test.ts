import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { LAYOUTS, POLICIES, UPDATES, WIDGETS, additions, fields, form, keystrokes, layoutCost, open, release, typing, type Field, type Rule } from "./metadata-driven-applications.js";

describe("metadata-driven applications", () => {
  it("handles a field type the client does not know under each policy", () => {
    const fs: Field[] = [{ day: 0, widget: 0, filled: true }, { day: 50, widget: 7, filled: true }, { day: 60, widget: 6, filled: false }, { day: 90, widget: 8, filled: true }];
    const c = { day: 70, release: 2, mobile: true };
    expect(open(fs, c, POLICIES[0])).toEqual({ broken: true, hidden: 0, wiped: 0, fallback: 0 });
    expect(open(fs, c, POLICIES[1])).toEqual({ broken: false, hidden: 1, wiped: 1, fallback: 0 });
    expect(open(fs, c, POLICIES[2])).toEqual({ broken: false, hidden: 1, wiped: 0, fallback: 0 });
    expect(open(fs, c, POLICIES[3])).toEqual({ broken: false, hidden: 0, wiped: 0, fallback: 1 });
    expect(open(fs, { day: 70, release: 5, mobile: false }, POLICIES[0]).broken).toBe(false);
  });

  it("re-evaluating only direct readers misses a value computed from the edited field", () => {
    const rules: Rule[] = [{ id: 0, kind: "computed", target: 1, reads: [0] }, { id: 1, kind: "visible", target: 2, reads: [1] }];
    const edits: [number, number][] = [[0, 3]];
    expect(typing(rules, [0, 0, 0], edits, UPDATES[0])).toEqual({ evals: 2, stale: 0 });
    expect(typing(rules, [0, 0, 0], edits, UPDATES[1])).toEqual({ evals: 1, stale: 1 });
    expect(typing(rules, [0, 0, 0], edits, UPDATES[2])).toEqual({ evals: 2, stale: 0 });
  });

  it("counts layouts, admin edits and rules per render", () => {
    const adds = [{ types: [0, 1], profiles: [0, 1, 2] }, { types: [0, 1, 2, 3, 4, 5, 6, 7], profiles: Array.from({ length: 12 }, (_, i) => i) }];
    expect(layoutCost(adds, LAYOUTS[0])).toEqual({ layouts: 96, edits: 6 + 96, rulesPerRender: 0 });
    expect(layoutCost(adds, LAYOUTS[1])).toEqual({ layouts: 8, edits: 3 + 8, rulesPerRender: 2 / 8 });
    expect(layoutCost(adds, LAYOUTS[2])).toEqual({ layouts: 1, edits: 2 + 1, rulesPerRender: 1 });
  });

  it("only adds fields of widget types the server had shipped on that day", () => {
    for (const f of fields(mulberry32(5), 300, 180)) expect(WIDGETS[f.widget]!.since).toBeLessThanOrEqual(release(f.day));
    expect([release(-5), release(13), release(14), release(180)]).toEqual([0, 0, 1, 12]);
  });

  it("property: the dependency graph is never stale and never evaluates more than every rule, nor fewer than direct readers", () => {
    for (let seed = 0; seed < 25; seed++) {
      const rng = mulberry32(seed);
      const n = rng.int(10, 120);
      const rules = form(rng, n);
      const { start, edits } = keystrokes(rng, rules, n, 60);
      const graph = typing(rules, start, edits, UPDATES[2]);
      expect(graph.stale).toBe(0);
      expect(graph.evals).toBeLessThanOrEqual(typing(rules, start, edits, UPDATES[0]).evals);
      expect(graph.evals).toBeGreaterThanOrEqual(typing(rules, start, edits, UPDATES[1]).evals);
      for (const how of LAYOUTS) expect(layoutCost(additions(rng, 10), how).edits).toBeGreaterThanOrEqual(10);
    }
  });
});
