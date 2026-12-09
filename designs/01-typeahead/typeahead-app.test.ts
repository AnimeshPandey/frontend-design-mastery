import { describe, expect, it } from "vitest";
import { advanceAsync, fakeClock } from "../../lib/clock.js";
import { createTypeaheadApp } from "./typeahead-app.js";

describe("design 01 typeahead-app", () => {
  it("latest wins when abort enabled under reordered latency", async () => {
    const clock = fakeClock(0);
    const paints: string[] = [];
    const app = createTypeaheadApp({
      debounceMs: 0,
      abortEnabled: true,
      clock,
      onPaint: (q) => paints.push(q),
      search: (query, signal) =>
        new Promise((resolve, reject) => {
          const delay = query.length <= 3 ? 200 : 20;
          const id = clock.setTimeout(() => resolve([query]), delay);
          signal?.addEventListener("abort", () => {
            clock.clearTimeout(id);
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    });

    app.input("abc");
    await advanceAsync(clock, 5);
    app.input("abcd");
    await advanceAsync(clock, 250);

    expect(app.lastQuery).toBe("abcd");
    expect(paints.at(-1)).toBe("abcd");
    expect(app.stalePaints).toBe(0);
  });

  it("counts cache hits on repeat query", async () => {
    const clock = fakeClock(0);
    let searches = 0;
    const app = createTypeaheadApp({
      debounceMs: 0,
      clock,
      search: async (q) => {
        searches++;
        await new Promise<void>((r) => clock.setTimeout(r, 10));
        return [q];
      },
    });
    app.input("hi");
    await advanceAsync(clock, 20);
    app.input("hi");
    await advanceAsync(clock, 20);
    expect(searches).toBe(1);
    expect(app.cacheHits).toBe(1);
  });
});
