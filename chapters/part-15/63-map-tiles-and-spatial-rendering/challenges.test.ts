import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

describe("Challenge 1 — Web Mercator conversion", () => {
  it("converts longitude and latitude to world pixels and tiles and back", async () => {
    // @ts-expect-error challenge
    const { lonLatToWorld, worldToLonLat, lonLatToTile } = await import("./map-tiles-and-spatial-rendering.js");
    expect(lonLatToWorld(0, 0, 0)).toEqual([128, 128]);
    expect(lonLatToTile(-0.1278, 51.5074, 10)).toEqual({ z: 10, x: 511, y: 340 });
    expect(lonLatToTile(139.6917, 35.6895, 12)).toEqual({ z: 12, x: 3637, y: 1612 });
    expect(lonLatToTile(0, 89, 3).y).toBe(0);
    expect(lonLatToTile(180, -89, 3)).toEqual({ z: 3, x: 7, y: 7 });
    const rng = mulberry32(2);
    for (let i = 0; i < 500; i++) {
      const [lon, lat, z] = [rng.next() * 360 - 180, rng.next() * 170 - 85, rng.int(0, 18)];
      const [x, y] = lonLatToWorld(lon, lat, z);
      const [lon2, lat2] = worldToLonLat(x, y, z);
      expect(Math.abs(lon2 - lon) + Math.abs(lat2 - lat)).toBeLessThan(1e-9);
    }
  });
});

describe("Challenge 2 — label collision", () => {
  it("keeps the highest-priority labels that do not overlap", async () => {
    // @ts-expect-error challenge
    const { placeLabels } = await import("./map-tiles-and-spatial-rendering.js");
    const box = (id: number, x: number, y: number, priority: number) => ({ id, x, y, w: 60, h: 14, priority });
    expect(placeLabels([box(1, 0, 0, 5), box(2, 30, 5, 9), box(3, 100, 0, 5), box(4, 89, 18, 1), box(5, 90, 19, 1)])).toEqual([2, 3, 5]);

    const rng = mulberry32(6);
    const labels = Array.from({ length: 1_500 }, (_, id) => box(id, rng.int(0, 1_000), rng.int(0, 700), rng.int(0, 9)));
    const kept = new Set<number>(placeLabels(labels));
    const hit = (a: (typeof labels)[0], b: (typeof labels)[0]) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    const shown = labels.filter((l) => kept.has(l.id));
    for (const a of shown) for (const b of shown) if (a.id < b.id) expect(hit(a, b)).toBe(false);
    for (const l of labels.filter((x) => !kept.has(x.id))) expect(shown.some((s) => hit(s, l) && s.priority >= l.priority)).toBe(true);
  });
});
