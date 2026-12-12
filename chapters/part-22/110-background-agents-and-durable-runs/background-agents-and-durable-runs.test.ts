import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { DEPLOY, RECOVER, WAIT, agentRuns, approvals, deploy, recover, wait } from "./background-agents-and-durable-runs.js";

describe("background agents and durable runs", () => {
  it("finishes every run with no redone work when nothing crashes", () => {
    const rs = [[{ seconds: 1, effect: true }, { seconds: 1, effect: false }]];
    const never = { next: () => 1 - 1e-12, int: (a: number) => a } as unknown as ReturnType<typeof mulberry32>;
    for (const r of RECOVER) expect(recover(never, rs, r)).toEqual({ finished: 1, redonePer1000: 0, twicePer1000: 0, halfDonePer1000: 0 });
  });

  it("fails or skips only the runs already past the inserted step, and versioning keeps old code for the longest parked run", () => {
    const fs = [{ steps: 5, parkedDays: 0 }, { steps: 20, parkedDays: 2 }];
    expect(DEPLOY.map((d) => deploy(fs, 12, d))).toEqual([
      { failed: 0, skipped: 1, codeDays: 0, workerDays: 0 },
      { failed: 1, skipped: 0, codeDays: 0, workerDays: 0 },
      { failed: 0, skipped: 0, codeDays: 2, workerDays: 0 },
      { failed: 0, skipped: 0, codeDays: 0, workerDays: 2 },
    ]);
  });

  it("gives up on approvals that take longer than the timeout", () => {
    const r = wait(mulberry32(1), [7_200, -1], { ...WAIT[0], hold: false });
    expect(r).toMatchObject({ failed: 1, waits: 1 });
  });

  it("property: journaling never finishes fewer runs or repeats more effects, and parked runs never hold a worker or get lost", () => {
    for (let seed = 0; seed < 5; seed++) {
      const rs = agentRuns(mulberry32(seed), 300);
      const [memory, restart, checkpoint, journal] = RECOVER.map((r) => recover(mulberry32(seed + 1), rs, r));
      expect(journal!.finished).toBe(1);
      expect(journal!.finished).toBeGreaterThanOrEqual(memory!.finished);
      expect(journal!.twicePer1000).toBe(0);
      expect(checkpoint!.twicePer1000).toBeLessThanOrEqual(restart!.twicePer1000);
      expect(checkpoint!.redonePer1000).toBeLessThanOrEqual(restart!.redonePer1000);
      const as = approvals(mulberry32(seed + 2), 300);
      const [, , parked, notified] = WAIT.map((w) => wait(mulberry32(seed + 3), as, w));
      expect(parked).toMatchObject({ workerHoursPer1000: 0, failed: 0 });
      expect(notified!.medianHours).toBeLessThanOrEqual(parked!.medianHours);
    }
  });
});
