/**
 * Challenges for chapter 13.
 */
import { describe, expect, it } from "vitest";
import { fakeClock, settle } from "../../../lib/clock.js";

describe("Challenge 1 — LRU cache bound", () => {
  it("evicts oldest entries past maxSize", async () => {
    const clock = fakeClock();
    // @ts-expect-error challenge export
    const { createTypeaheadLru } = await import("./typeahead.js");
    let network = 0;
    const ta = createTypeaheadLru({
      debounceMs: 0,
      clock,
      maxSize: 2,
      search: async (q: string) => {
        network++;
        await new Promise<void>((r) => clock.setTimeout(r, 1));
        return [q];
      },
    });
    for (const q of ["a", "b", "c"]) {
      ta.input(q);
      clock.advance(0);
      await settle(
        clock,
        (async () => {
          while (ta.pending) {
            clock.advance(1);
            await Promise.resolve();
          }
        })(),
        1000,
      );
    }
    const before = network;
    ta.input("a");
    clock.advance(0);
    await settle(
      clock,
      (async () => {
        while (ta.pending) {
          clock.advance(1);
          await Promise.resolve();
        }
      })(),
      1000,
    );
    expect(network).toBe(before + 1);
    ta.dispose();
  });
});

describe("Challenge 2 — safe highlight ranges", () => {
  it("returns text ranges instead of HTML", async () => {
    // @ts-expect-error challenge export
    const { highlightRanges } = await import("./typeahead.js");
    const ranges = highlightRanges("react router", "re");
    expect(ranges).toEqual([{ start: 0, end: 2 }]);
    expect(JSON.stringify(ranges)).not.toMatch(/</);
  });
});
