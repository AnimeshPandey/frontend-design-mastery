import { describe, expect, it } from "vitest";
import { fakeClock } from "../../../lib/clock.js";

describe("Challenge 1 — version poller with a safe reload", () => {
  it("detects a new version but never reloads while a form is dirty", async () => {
    // @ts-expect-error challenge
    const { createVersionPoller } = await import("./deployment-skew-and-versioning.js");
    const clock = fakeClock();
    let served = "v1";
    let dirty = false;
    const p = createVersionPoller({ clock, intervalMs: 60_000, current: "v1", fetchVersion: () => served, isFormDirty: () => dirty });
    clock.advance(60_000);
    expect(p.updateAvailable()).toBe(false);
    served = "v2";
    dirty = true;
    clock.advance(60_000);
    expect(p.updateAvailable()).toBe(true);
    expect(p.onNavigate()).toBe("stay");
    dirty = false;
    expect(p.onNavigate()).toBe("reload");
    p.stop();
    served = "v3";
    clock.advance(600_000);
    expect(p.polls()).toBe(2);
  });
});

describe("Challenge 2 — N-1 schema compatibility", () => {
  it("lists changes that break clients built against the old schema", async () => {
    // @ts-expect-error challenge
    const { breakingChanges } = await import("./deployment-skew-and-versioning.js");
    const oldSchema = {
      request: { id: { type: "string", required: true }, note: { type: "string", required: false } },
      response: { total: { type: "number" }, items: { type: "array" }, currency: { type: "string" } },
    };
    const newSchema = {
      request: { id: { type: "string", required: true }, region: { type: "string", required: true }, coupon: { type: "string", required: false } },
      response: { total: { type: "string" }, items: { type: "array" }, discount: { type: "number" } },
    };
    expect(breakingChanges(oldSchema, newSchema)).toEqual([
      "request.region: new required field",
      "response.currency: removed",
      "response.total: type number -> string",
    ]);
    expect(breakingChanges(oldSchema, oldSchema)).toEqual([]);
  });
});
