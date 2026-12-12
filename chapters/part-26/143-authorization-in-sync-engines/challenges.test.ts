import { describe, expect, it } from "vitest";

describe("Challenge 1: compile a read rule into a row filter", () => {
  const rows = [
    { id: "a", ownerId: "u1", projectId: "p1", status: "open" },
    { id: "b", ownerId: "u2", projectId: "p2", status: "open" },
    { id: "c", ownerId: "u2", projectId: "p3", status: "archived" },
    { id: "d", ownerId: "u3", projectId: "p9", status: "open" },
  ];
  const ctx = { user: "u1", projects: ["p2", "p3"] };

  it("supports eq, in, all and any, with $variables from the context", async () => {
    // @ts-expect-error challenge
    const { compileRule } = await import("./authorization-in-sync-engines.js");
    const rule = { any: [{ field: "ownerId", eq: "$user" }, { all: [{ field: "projectId", in: "$projects" }, { field: "status", eq: "open" }] }] };
    expect(rows.filter(compileRule(rule, ctx)).map((r) => r.id)).toEqual(["a", "b"]);
    expect(rows.filter(compileRule({ field: "projectId", in: ["p9", "p1"] }, ctx)).map((r) => r.id)).toEqual(["a", "d"]);
  });

  it("treats an empty any as no rows and an empty all as every row, and rejects unknown variables", async () => {
    // @ts-expect-error challenge
    const { compileRule } = await import("./authorization-in-sync-engines.js");
    expect(rows.filter(compileRule({ any: [] }, ctx))).toEqual([]);
    expect(rows.filter(compileRule({ all: [] }, ctx))).toHaveLength(4);
    expect(() => compileRule({ field: "teamId", eq: "$team" }, ctx)).toThrow(/\$team/);
    expect(() => compileRule({ field: "projectId", in: "$user" }, ctx)).toThrow(/array/);
  });
});

describe("Challenge 2: replay a client's queued writes on the server", () => {
  const can = (project: string) => project !== "p2";

  it("applies allowed writes, rejects the rest, and rejects later writes to a row after a rejection", async () => {
    // @ts-expect-error challenge
    const { replay } = await import("./authorization-in-sync-engines.js");
    const batch = [
      { id: "m1", row: "r1", project: "p1" },
      { id: "m2", row: "r2", project: "p2" },
      { id: "m3", row: "r2", project: "p1" },
      { id: "m4", row: "r3", project: "p1" },
    ];
    expect(replay(batch, can, new Set())).toEqual({ applied: ["m1", "m4"], rejected: ["m2", "m3"], duplicates: [] });
  });

  it("skips writes already applied, in an earlier batch or earlier in this one", async () => {
    // @ts-expect-error challenge
    const { replay } = await import("./authorization-in-sync-engines.js");
    const seen = new Set(["m1"]);
    const batch = [
      { id: "m1", row: "r1", project: "p1" },
      { id: "m5", row: "r1", project: "p1" },
      { id: "m5", row: "r1", project: "p1" },
    ];
    expect(replay(batch, can, seen)).toEqual({ applied: ["m5"], rejected: [], duplicates: ["m1", "m5"] });
    expect([...seen]).toEqual(["m1", "m5"]);
  });
});
