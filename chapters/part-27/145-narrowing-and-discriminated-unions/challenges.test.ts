import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { score } from "../../../lib/typecheck.js";

const source = () => readFileSync(join(import.meta.dirname, "narrowing-and-discriminated-unions.ts"), "utf8");

describe("Challenge 1: reduceUpload", () => {
  it("ignores events that make no sense in the current state", async () => {
    // @ts-expect-error challenge
    const { reduceUpload } = await import("./narrowing-and-discriminated-unions.js");
    const idle = { status: "idle" };
    expect(reduceUpload(idle, { type: "progress", progress: 0.5 })).toEqual(idle);
    const up = reduceUpload(idle, { type: "start" });
    expect(up).toEqual({ status: "uploading", progress: 0 });
    expect(reduceUpload(up, { type: "progress", progress: 0.5 })).toEqual({ status: "uploading", progress: 0.5 });
    const done = reduceUpload(up, { type: "finish", url: "/a.png" });
    expect(done).toEqual({ status: "done", url: "/a.png" });
    expect(reduceUpload(done, { type: "error", reason: "late" })).toEqual(done);
    expect(reduceUpload(up, { type: "error", reason: "offline" })).toEqual({ status: "failed", reason: "offline" });
  });

  it("only lets progress be read while uploading", () => {
    const state = 'reduceUpload({ status: "idle" }, { type: "start" })';
    const s = score(source(), "reduceUpload", [
      { code: `{ const s = ${state}; if (s.status === "uploading") s.progress.toFixed(); }`, wrong: false },
      { code: `{ const s = ${state}; if (s.status === "done") s.url.toUpperCase(); }`, wrong: false },
      { code: `{ const s = ${state}; s.progress; }`, wrong: true },
      { code: `{ const s = ${state}; if (s.status === "done") s.progress; }`, wrong: true },
      { code: `reduceUpload({ status: "uploading" }, { type: "start" });`, wrong: true },
    ]);
    expect(s).toEqual({ caught: 3, wrong: 3, falseAlarms: 0 });
  });
});

describe("Challenge 2: isAccount", () => {
  it("rejects every payload missing part of the shape", async () => {
    // @ts-expect-error challenge
    const { isAccount } = await import("./narrowing-and-discriminated-unions.js");
    expect(isAccount({ id: 1, owner: { name: "Ada" } })).toBe(true);
    for (const bad of [null, "x", {}, { id: "1", owner: { name: "Ada" } }, { id: 1 }, { id: 1, owner: null }, { id: 1, owner: {} }, { id: 1, owner: { name: 2 } }]) {
      expect(isAccount(bad)).toBe(false);
    }
  });

  it("narrows unknown to the account type", () => {
    const s = score(source(), "isAccount", [
      { code: "{ const v: unknown = 0; if (isAccount(v)) v.owner.name.toUpperCase(); }", wrong: false },
      { code: "{ const v: unknown = 0; if (isAccount(v)) v.owner.email; }", wrong: true },
    ]);
    expect(s).toEqual({ caught: 1, wrong: 1, falseAlarms: 0 });
  });
});
