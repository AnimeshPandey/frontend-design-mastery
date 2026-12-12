import { describe, expect, it } from "vitest";
import {
  createHydrationModel,
  renderStable,
  renderWithNow,
  RENDER_MODES,
  loadTimeline,
  renderModeRun,
} from "./ssr-hydration.js";
import { mulberry32 } from "../../../lib/rng.js";

describe("HydrationModel", () => {
  it("counts mismatches when client HTML differs", () => {
    const m = createHydrationModel();
    const server = renderStable("x", 1);
    const r = m.hydrate(server, () => renderStable("x", 2), {});
    expect(r.mismatches).toBeGreaterThan(0);
    expect(m.mismatchCount()).toBe(r.mismatches);
  });

  it("identical render inputs ⇒ 0 mismatch", () => {
    const m = createHydrationModel();
    const html = renderStable("x", 42);
    const r = m.hydrate(html, () => renderStable("x", 42), {});
    expect(r.mismatches).toBe(0);
  });

  it("Date.now-like drift causes mismatches", () => {
    const m = createHydrationModel();
    let t = 0;
    const server = renderWithNow("t", () => 0);
    const r = m.hydrate(server, () => renderWithNow("t", () => ++t), {});
    expect(r.mismatches).toBeGreaterThan(0);
  });
});

describe("property: identical inputs never mismatch", () => {
  it("matching renders give 0 mismatches, differing values at least 1, and the total adds up", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const model = createHydrationModel();
      let expected = 0;
      for (let k = rng.int(1, 10); k > 0; k--) {
        const label = `l${rng.int(0, 9)}`;
        const server = rng.int(0, 99);
        const client = rng.next() < 0.5 ? server : rng.int(0, 99);
        const res = model.hydrate(renderStable(label, server), () => renderStable(label, client), {});
        if (server === client) expect(res.mismatches).toBe(0);
        else expect(res.mismatches).toBeGreaterThanOrEqual(1);
        expected += res.mismatches;
        expect(model.checksum(res.serverHtml) === model.checksum(res.clientHtml)).toBe(server === client);
      }
      expect(model.mismatchCount()).toBe(expected);
    }
  });
});

describe("loadTimeline", () => {
  it("puts content and interactivity at different times per rendering mode", () => {
    const v = { rttMs: 100, cpu: 2, tapAfterMs: 1000 };
    expect(RENDER_MODES.map((m) => loadTimeline(v, m))).toEqual([
      { lcp: 3330, tti: 3330 },
      { lcp: 490, tti: 3350 },
      { lcp: 340, tti: 3200 },
      { lcp: 490, tti: 830 },
    ]);
  });

  it("counts a tap before hydration as dead", () => {
    const v = { rttMs: 100, cpu: 2, tapAfterMs: 1000 };
    expect(RENDER_MODES.map((m) => renderModeRun([v], m).deadTapPct)).toEqual([0, 100, 100, 0]);
  });
});
