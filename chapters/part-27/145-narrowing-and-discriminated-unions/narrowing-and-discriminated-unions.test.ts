import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import {
  assertNever,
  canRefresh,
  isUser,
  reduce,
  view,
  type Request,
} from "./narrowing-and-discriminated-unions.js";

const idle: Request = { status: "idle" };

describe("reduce", () => {
  it("replaces the whole state, so nothing old survives a retry", () => {
    const failed = reduce(idle, { type: "fail", error: "503" });
    expect(reduce(failed, { type: "fetch" })).toEqual({ status: "loading" });
  });

  it("throws on an event the types do not allow", () => {
    expect(() => reduce(idle, { type: "nope" } as never)).toThrow(/unhandled case/);
    expect(() => assertNever("x" as never)).toThrow();
  });
});

describe("views", () => {
  it("renders each state", () => {
    expect(view({ status: "success", data: ["a", "b"] })).toBe("2 rows");
    expect(view({ status: "error", error: "503" })).toBe("Failed: 503");
    expect(canRefresh(idle)).toBe(false);
  });
});

describe("isUser", () => {
  it("checks the field it promises", () => {
    expect(isUser({ name: "Ada" })).toBe(true);
    expect(isUser({ name: 1 })).toBe(false);
    expect(isUser(null)).toBe(false);
  });
});

it("property: after any run of events the state holds only the fields of its status", () => {
  const fields = { idle: [], loading: [], success: ["data"], error: ["error"] } as const;
  const events = [{ type: "fetch" }, { type: "ok", data: ["a"] }, { type: "fail", error: "503" }] as const;
  for (let seed = 1; seed <= 40; seed++) {
    const rng = mulberry32(seed);
    let state: Request = { status: "idle" };
    for (let n = 0; n < 15; n++) {
      state = reduce(state, events[rng.int(0, events.length - 1)]! as Parameters<typeof reduce>[1]);
      expect(Object.keys(state).filter((k) => k !== "status")).toEqual([...fields[state.status]]);
    }
  }
});
