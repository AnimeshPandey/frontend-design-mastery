import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

const caps = { builtin: "available", webgpu: true, cached: false, freeGb: 50, metered: false, online: true };
const need = { onDeviceOnly: false, canWait: true, builtinFits: true, modelGb: 1.5 };

describe("Challenge 1 — choose where a request runs", () => {
  it("prefers a built-in model that is there, then a cached WebGPU model, then a download, then the cloud", async () => {
    // @ts-expect-error challenge
    const { choosePath } = await import("./models-in-the-browser.js");
    expect(choosePath(caps, need)).toEqual({ path: "built-in", download: false });
    expect(choosePath({ ...caps, builtin: "downloadable" }, need)).toEqual({ path: "built-in", download: true });
    expect(choosePath({ ...caps, builtin: "downloading" }, need)).toEqual({ path: "built-in", download: false });
    expect(choosePath({ ...caps, builtin: "unavailable", cached: true }, need)).toEqual({ path: "webgpu", download: false });
    expect(choosePath({ ...caps, builtin: undefined }, need)).toEqual({ path: "webgpu", download: true });
    expect(choosePath({ ...caps, builtin: "available" }, { ...need, builtinFits: false })).toEqual({ path: "webgpu", download: true });
  });

  it("downloads only when the person can wait, the connection is unmetered and storage has 20% headroom", async () => {
    // @ts-expect-error challenge
    const { choosePath } = await import("./models-in-the-browser.js");
    const none = { ...caps, builtin: "unavailable" };
    expect(choosePath({ ...caps, builtin: "downloadable" }, { ...need, canWait: false })).toEqual({ path: "cloud", download: false });
    expect(choosePath({ ...none, metered: true }, need)).toEqual({ path: "cloud", download: false });
    expect(choosePath({ ...none, freeGb: 1.79 }, need)).toEqual({ path: "cloud", download: false });
    expect(choosePath({ ...none, freeGb: 1.8 }, need)).toEqual({ path: "webgpu", download: true });
    expect(choosePath({ ...none, webgpu: false }, need)).toEqual({ path: "cloud", download: false });
  });

  it("never sends private text to the cloud, and gives up offline", async () => {
    // @ts-expect-error challenge
    const { choosePath } = await import("./models-in-the-browser.js");
    const none = { ...caps, builtin: "unavailable", webgpu: false };
    expect(choosePath(none, { ...need, onDeviceOnly: true })).toEqual({ path: "none", download: false });
    expect(choosePath({ ...none, online: false }, need)).toEqual({ path: "none", download: false });
    expect(choosePath({ ...caps, online: false, builtin: "downloadable" }, need)).toEqual({ path: "none", download: false });
    expect(choosePath({ ...caps, online: false, builtin: "unavailable", cached: true }, need)).toEqual({ path: "webgpu", download: false });
  });
});

describe("Challenge 2 — plan the rest of a model download", () => {
  it("fetches whole missing chunks, merged into ranges, with HTTP Range headers", async () => {
    // @ts-expect-error challenge
    const { downloadPlan } = await import("./models-in-the-browser.js");
    expect(downloadPlan(1_000, 100, [], 10_000)).toEqual({ ranges: [[0, 1_000]], headers: ["bytes=0-999"], bytes: 1_000 });
    expect(downloadPlan(1_000, 100, [[0, 300], [500, 1_000]], 10_000)).toEqual({ ranges: [[300, 500]], headers: ["bytes=300-499"], bytes: 200 });
    expect(downloadPlan(1_000, 100, [[0, 250], [600, 700]], 10_000)).toEqual({ ranges: [[200, 600], [700, 1_000]], headers: ["bytes=200-599", "bytes=700-999"], bytes: 700 });
    expect(downloadPlan(950, 100, [[0, 900]], 10_000)).toEqual({ ranges: [[900, 950]], headers: ["bytes=900-949"], bytes: 50 });
  });

  it("merges overlapping and unsorted pieces, ignores bytes past the end, and refuses to exceed the quota", async () => {
    // @ts-expect-error challenge
    const { downloadPlan } = await import("./models-in-the-browser.js");
    expect(downloadPlan(1_000, 100, [[450, 520], [100, 200], [180, 460], [990, 5_000]], 10_000).ranges).toEqual([[0, 100], [500, 1_000]]);
    expect(downloadPlan(1_000, 100, [[0, 2_000]], 0)).toEqual({ ranges: [], headers: [], bytes: 0 });
    expect(downloadPlan(0, 100, [], 0)).toEqual({ ranges: [], headers: [], bytes: 0 });
    expect(() => downloadPlan(1_000, 100, [[0, 500]], 499)).toThrow(RangeError);
    expect(() => downloadPlan(1_000, 0, [], 1)).toThrow(RangeError);
  });

  it("property: the plan plus what is stored covers every byte, and fetches only chunks that were incomplete", async () => {
    // @ts-expect-error challenge
    const { downloadPlan } = await import("./models-in-the-browser.js");
    const rng = mulberry32(112);
    for (let t = 0; t < 200; t++) {
      const total = rng.int(1, 3_000);
      const chunk = rng.int(1, 400);
      const have = Array.from({ length: rng.int(0, 6) }, () => {
        const a = rng.int(0, total);
        return [a, a + rng.int(0, 800)] as [number, number];
      });
      const plan = downloadPlan(total, chunk, have, Infinity);
      const covered = new Uint8Array(total);
      for (const [a, b] of [...have, ...plan.ranges]) covered.fill(1, Math.min(a, total), Math.min(b, total));
      expect(covered.every((x) => x === 1)).toBe(true);
      for (const [a, b] of plan.ranges) {
        expect(a % chunk).toBe(0);
        expect(b === total || b % chunk === 0).toBe(true);
      }
      for (let i = 1; i < plan.ranges.length; i++) expect(plan.ranges[i]![0]).toBeGreaterThan(plan.ranges[i - 1]![1]);
      expect(plan.bytes).toBe(plan.ranges.reduce((n: number, [a, b]: number[]) => n + b! - a!, 0));
    }
  });
});
