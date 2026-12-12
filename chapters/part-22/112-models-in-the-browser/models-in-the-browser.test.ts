import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { DOWNLOAD, PATHS, ROUTE, download, downloadSeconds, path, routeTasks, sessions, tasks, type Session } from "./models-in-the-browser.js";

const s = (over: Partial<Session>): Session => ({ builtin: "none", webgpu: false, metered: false, mbps: 100, uses: 1, useAt: 10, minutes: 60, ...over });

describe("models in the browser", () => {
  it("answers on the device only where the device can, and in the cloud elsewhere", () => {
    const ss = [s({ builtin: "available", webgpu: true }), s({ webgpu: true }), s({})];
    expect(PATHS.map((p) => path(ss, p).works)).toEqual([1, 1 / 3, 2 / 3, 1]);
    expect(path(ss, PATHS[3]).leftDevice).toBeCloseTo(2 / 3);
  });

  it("downloads for non-users only when eager, and never on metered connections when told not to", () => {
    const ss = [s({ webgpu: true, uses: 0 }), s({ webgpu: true, metered: true })];
    expect(download(ss, DOWNLOAD[0]).unusedGb).toBeGreaterThan(0);
    expect(download(ss, DOWNLOAD[1]).unusedGb).toBe(0);
    expect(download(ss, DOWNLOAD[3]).meteredGb).toBe(0);
    expect(downloadSeconds(s({ mbps: 100 }))).toBe(120);
  });

  it("property: hybrid paths reach everyone, lazy downloads waste nothing on non-users, and escalation never passes fewer", () => {
    for (let seed = 0; seed < 5; seed++) {
      const ss = sessions(mulberry32(seed), 2_000);
      const [cloud, builtin, , hybrid] = PATHS.map((p) => path(ss, p));
      expect(hybrid!.works).toBe(1);
      expect(hybrid!.cost).toBeLessThanOrEqual(cloud!.cost);
      expect(builtin!.leftDevice).toBe(0);
      const [eager, lazy] = DOWNLOAD.map((d) => download(ss, d));
      expect(lazy!.unusedGb).toBe(0);
      expect(eager!.unusedGb).toBeGreaterThan(0);
      const ts = tasks(mulberry32(seed + 1), 500);
      const [, , light, escalate] = ROUTE.map((r) => routeTasks(mulberry32(seed + 2), ts, r));
      expect(escalate!.pass).toBeGreaterThanOrEqual(light!.pass);
    }
  });
});
