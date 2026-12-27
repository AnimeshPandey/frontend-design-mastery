import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { score } from "../../../lib/typecheck.js";

const source = () => readFileSync(join(import.meta.dirname, "types-at-the-runtime-boundary.ts"), "utf8");

describe("Challenge 1: optional", () => {
  it("accepts a missing field and still checks a present one", async () => {
    // @ts-expect-error challenge
    const { optional, object, string } = await import("./types-at-the-runtime-boundary.js");
    const User = object({ name: string, nickname: optional(string) });
    expect(User.parse({ name: "Ada" }).nickname).toBeUndefined();
    expect(User.parse({ name: "Ada", nickname: "A" }).nickname).toBe("A");
    expect(() => User.parse({ name: "Ada", nickname: 1 })).toThrow("$.nickname");
    expect(() => User.parse({ name: "Ada", nickname: null })).toThrow("$.nickname");
  });

  it("puts undefined into the inferred type", () => {
    const user = "object({ name: string, nickname: optional(string) }).parse(null)";
    const s = score(source(), "object, optional, string", [
      { code: `${user}.name.toUpperCase();`, wrong: false },
      { code: `${user}.nickname?.toUpperCase();`, wrong: false },
      { code: `${user}.nickname.toUpperCase();`, wrong: true },
    ]);
    expect(s).toEqual({ caught: 1, wrong: 1, falseAlarms: 0 });
  });
});

describe("Challenge 2: safeParse", () => {
  it("reports success or the failing path without throwing", async () => {
    // @ts-expect-error challenge
    const { safeParse, Order } = await import("./types-at-the-runtime-boundary.js");
    expect(safeParse(Order, { id: "o", total: 1, items: [] })).toEqual({ ok: true, data: { id: "o", total: 1, items: [] } });
    expect(safeParse(Order, { id: "o", total: "1", items: [] })).toEqual({ ok: false, path: "$.total" });
    expect(() =>
      safeParse(
        {
          parse: () => {
            throw new RangeError("bug");
          },
        },
        1,
      ),
    ).toThrow(RangeError);
  });

  it("only lets data be read after checking ok", () => {
    const s = score(source(), "safeParse, Order", [
      { code: "{ const r = safeParse(Order, null); if (r.ok) r.data.total.toFixed(); }", wrong: false },
      { code: "{ const r = safeParse(Order, null); if (!r.ok) r.path.toUpperCase(); }", wrong: false },
      { code: "{ const r = safeParse(Order, null); r.data; }", wrong: true },
      { code: "{ const r = safeParse(Order, null); if (!r.ok) r.data; }", wrong: true },
    ]);
    expect(s).toEqual({ caught: 2, wrong: 2, falseAlarms: 0 });
  });
});
