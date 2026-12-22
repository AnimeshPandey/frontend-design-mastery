import { describe, expect, it } from "vitest";
import { fakeClock, settle } from "./clock.js";

describe("settle", () => {
  it("resumes an await chain at the time its timer fired", async () => {
    const clock = fakeClock(0);
    const sleep = (ms: number) => new Promise<void>((r) => clock.setTimeout(r, ms));
    const at: number[] = [];
    const work = (async () => {
      for (let i = 0; i < 3; i++) {
        await sleep(200);
        await Promise.resolve();
        await Promise.resolve();
        at.push(clock.now());
      }
    })();
    await settle(clock, work, 1000);
    expect(at).toEqual([200, 400, 600]);
  });

  it("still times out on the fake clock", async () => {
    const clock = fakeClock(0);
    await expect(settle(clock, new Promise(() => {}), 50)).rejects.toThrow("settle timed out after 50ms");
  });
});
