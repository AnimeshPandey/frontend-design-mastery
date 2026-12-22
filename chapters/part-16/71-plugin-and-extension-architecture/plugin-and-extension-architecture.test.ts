import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { ACTIVATION, activationRun, attempts, capabilityFacade, createHost, makePlugins, runPlugins, simulateEvents, type Plugin } from "./plugin-and-extension-architecture.js";

describe("capabilities", () => {
  it("exposes only granted methods, frozen, and still calls through to the host", () => {
    const log: string[] = [];
    const api = capabilityFacade(createHost(log), ["document.read", "clipboard"]);
    expect(Object.keys(api).sort()).toEqual(["clipboard", "document.read"]);
    expect(api.network).toBeUndefined();
    expect(Object.isFrozen(api)).toBe(true);
    api.clipboard!();
    expect(log).toEqual(["clipboard"]);
  });

  it("makes compromised plugins try every privileged capability", () => {
    const p: Plugin = { id: 0, grants: ["document.read", "network"], compromised: true, cost: () => 1 };
    expect(attempts(p)).toEqual(["document.read", "network", "clipboard", "storage"]);
    expect(attempts({ ...p, compromised: false })).toEqual(["document.read", "network"]);
  });

  it("property: a facade never lets an ungranted call through", () => {
    for (let seed = 0; seed < 200; seed++) {
      const plugins = makePlugins(mulberry32(seed), 20, [seed % 20, (seed * 7) % 20], 3);
      if (runPlugins(plugins, "capability facade").succeeded !== 0) throw new Error(`seed ${seed}`);
      const shared = runPlugins(plugins, "shared host object");
      if (shared.succeeded !== shared.outside || shared.canReachPrivileged !== 20) throw new Error(`seed ${seed}`);
    }
  });
});

describe("long-task attribution", () => {
  it("blames the slow plugin when each hook is its own task", () => {
    for (let seed = 0; seed < 20; seed++) {
      const plugins = makePlugins(mulberry32(seed), 20, [], seed);
      const per = simulateEvents(mulberry32(seed + 1), plugins, 500, true);
      const one = simulateEvents(mulberry32(seed + 1), plugins, 500, false);
      expect(per.top).toBe(seed);
      expect(one.top).toBe(-1);
      expect(per.blocking).toBeLessThanOrEqual(one.blocking);
    }
  });
});

describe("activationRun", () => {
  it("moves activation cost between startup, the first command and the time after paint", () => {
    const plugins = [
      { cost: 100, event: 0 },
      { cost: 60, event: 1_000 },
      { cost: 40, event: null },
    ];
    expect(ACTIVATION.map((a) => activationRun(plugins, a))).toEqual([
      { firstPaint: 500, fileReady: 500, activated: 3, activationMs: 200, longTasks: 0, slowestCommand: 0 },
      { firstPaint: 400, fileReady: 400, activated: 2, activationMs: 160, longTasks: 1, slowestCommand: 60 },
      { firstPaint: 300, fileReady: 400, activated: 2, activationMs: 160, longTasks: 2, slowestCommand: 60 },
      { firstPaint: 300, fileReady: 400, activated: 3, activationMs: 200, longTasks: 2, slowestCommand: 0 },
    ]);
  });
});
