import { describe, expect, it } from "vitest";
import {
  createHydrationModel,
  renderStable,
  renderWithNow,
} from "./ssr-hydration.js";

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
