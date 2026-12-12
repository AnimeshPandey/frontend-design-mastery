import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { CHECKS, COL_W, FIT, NODE_H, PER_LAYER, RENDERERS, ROW_H, caughtWhenConnecting, cycleCheck, edgeCrossings, frame, grow, layered, mistakes, placeNew, visibleNodes, workflow, type Pos } from "./node-graph-editors-and-workflow-builders.js";

const g = workflow(mulberry32(1));
const overlaps = (pos: Pos[]) => pos.some((p, i) => pos.some((q, j) => j > i && p.x === q.x && Math.abs(p.y - q.y) < NODE_H));

describe("node graph editors and workflow builders", () => {
  it("builds a workflow whose edges join neighbouring columns", () => {
    expect(g.nodes).toHaveLength(2_000);
    expect(g.edges.every((e) => g.nodes[e.to]!.layer === g.nodes[e.from]!.layer + 1)).toBe(true);
    const inputs = g.nodes.slice(PER_LAYER).map((n) => g.edges.filter((e) => e.to === n.id).length);
    expect(inputs.every((k) => k === 1 || k === 2)).toBe(true);
  });

  it("mounts only what is visible, and skips detail when zoomed out", () => {
    expect(visibleNodes(g, FIT).size).toBe(2_000);
    const view = { x: 6_000, y: 3_000, zoom: 1 };
    const [all, memo, culled] = RENDERERS.slice(0, 3).map((r) => frame(g, r, view, 1_025));
    expect(culled!.mounted).toBeLessThan(200);
    expect(memo!.dragMs).toBeLessThan(all!.dragMs / 10);
    expect(culled!.dragMs).toBeLessThan(memo!.dragMs);
    expect(frame(g, RENDERERS[3], FIT, 0).firstMs).toBeLessThan(frame(g, RENDERERS[2], FIT, 0).firstMs / 5);
  });

  it("catches more mistakes at each level of checking, and refuses a connection that closes a loop", () => {
    const ms = mistakes(mulberry32(2), 5_000);
    const caught = CHECKS.map((c) => ms.filter((m) => caughtWhenConnecting(m, c)).length);
    expect(caught[0]).toBe(0);
    expect(caught).toEqual([...caught].sort((a, b) => a - b));
    const child = g.edges.find((e) => e.from === 0)!.to;
    expect(cycleCheck(g, child, 0, false).cycle).toBe(true);
    expect(cycleCheck(g, 0, child, true)).toEqual({ cycle: false, visited: 1 });
  });

  it("counts crossing edges, lays children right of parents and places new nodes in free space", () => {
    const x: Pos[] = [{ x: 0, y: 0 }, { x: 0, y: ROW_H }, { x: COL_W, y: 0 }, { x: COL_W, y: ROW_H }];
    expect(edgeCrossings(x, [[], [], [1], [0]])).toBe(1);
    expect(edgeCrossings(x, [[], [], [0], [1]])).toBe(0);
    const pos = layered([[], [0], [0], [1, 2]]);
    expect(pos.map((p) => p.x)).toEqual([0, COL_W, COL_W, 2 * COL_W]);
    expect(placeNew([{ x: 0, y: 0 }, { x: COL_W, y: 0 }], [0])).toEqual({ x: COL_W, y: ROW_H });
  });

  it("property: layouts never overlap nodes and always flow left to right; pruned cycle checks agree", () => {
    for (let seed = 0; seed < 20; seed++) {
      const parents = grow(mulberry32(seed), 60);
      const auto = layered(parents);
      let placed: Pos[] = [{ x: 0, y: 0 }];
      for (const ps of parents.slice(1)) placed = [...placed, placeNew(placed, ps)];
      for (const pos of [auto, placed]) {
        expect(overlaps(pos)).toBe(false);
        expect(parents.every((ps, c) => ps.every((p) => pos[p]!.x < pos[c]!.x))).toBe(true);
      }
      const rng = mulberry32(seed + 100);
      for (let i = 0; i < 20; i++) {
        const a = Math.floor(rng.next() * 2_000);
        const b = Math.floor(rng.next() * 2_000);
        expect(cycleCheck(g, a, b, true).cycle).toBe(cycleCheck(g, a, b, false).cycle);
      }
    }
  });
});
