import { describe, expect, it } from "vitest";

describe("Challenge 1 — dirty rect redraw", () => {
  it("redraws only dirty cells", async () => {
    // @ts-expect-error challenge
    const { dirtyDraw } = await import("./canvas-virtual-grid.js");
    const d = dirtyDraw({ cells: 1000, dirty: [1, 2, 3] });
    expect(d.drawCalls).toBe(3);
  });
});

describe("Challenge 2 — a11y mirror DOM", () => {
  it("exposes active cell to SR mirror", async () => {
    // @ts-expect-error challenge
    const { createA11yMirror } = await import("./canvas-virtual-grid.js");
    const m = createA11yMirror();
    m.focus(2, 4);
    expect(m.announcement()).toMatch(/2.*4|r2c4/i);
  });
});
