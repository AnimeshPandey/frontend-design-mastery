import { describe, expect, it } from "vitest";

const freeze = <T>(x: T): T => {
  if (x && typeof x === "object") {
    for (const v of Object.values(x)) freeze(v);
    Object.freeze(x);
  }
  return x;
};

describe("Challenge 1 — rebase pending mutations on the server's confirmed state", () => {
  const confirmed = { i1: { title: "A", est: 2, labels: ["bug"] }, i2: { title: "B", est: 1, labels: [] } };
  const pending = [
    { id: 7, op: "inc", key: "i1", field: "est", by: 3 },
    { id: 8, op: "add", key: "i1", field: "labels", value: "ui" },
  ];

  it("replays pending operations on top of other people's changes", async () => {
    // @ts-expect-error challenge
    const { rebase } = await import("./sync-engines-and-client-databases.js");
    const r = rebase(freeze(confirmed), freeze(pending), freeze({ rows: { i1: { title: "A", est: 5, labels: ["bug", "p1"] } }, lastMutationID: 6 }));
    expect(r.view.i1).toEqual({ title: "A", est: 8, labels: ["bug", "p1", "ui"] });
    expect(r.confirmed.i1).toEqual({ title: "A", est: 5, labels: ["bug", "p1"] });
    expect(r.pending.map((m: { id: number }) => m.id)).toEqual([7, 8]);
  });

  it("drops confirmed mutations instead of applying them twice", async () => {
    // @ts-expect-error challenge
    const { rebase } = await import("./sync-engines-and-client-databases.js");
    const r = rebase(confirmed, pending, { rows: { i1: { title: "A", est: 8, labels: ["bug", "p1"] } }, lastMutationID: 7 });
    expect(r.view.i1).toEqual({ title: "A", est: 8, labels: ["bug", "p1", "ui"] });
    expect(r.pending.map((m: { id: number }) => m.id)).toEqual([8]);
    expect(rebase(confirmed, [{ id: 9, op: "add", key: "i1", field: "labels", value: "bug" }], { rows: {}, lastMutationID: 0 }).view.i1.labels).toEqual(["bug"]);
  });

  it("handles rows deleted on the server, and local creates and deletes", async () => {
    // @ts-expect-error challenge
    const { rebase } = await import("./sync-engines-and-client-databases.js");
    const local = [
      { id: 3, op: "set", key: "i2", field: "title", value: "B2" },
      { id: 4, op: "create", key: "i3", value: { title: "C", est: 0, labels: [] } },
      { id: 5, op: "delete", key: "i1" },
    ];
    const r = rebase(freeze(confirmed), freeze(local), freeze({ rows: { i2: null }, lastMutationID: 2 }));
    expect(Object.keys(r.confirmed).sort()).toEqual(["i1"]);
    expect(r.view).toEqual({ i3: { title: "C", est: 0, labels: [] } });
    expect(r.pending).toHaveLength(3);
  });
});

describe("Challenge 2 — plan which queries need the server", () => {
  it("answers locally from synced queries that cover a new one, and from queries fetched earlier in the plan", async () => {
    // @ts-expect-error challenge
    const { syncPlan } = await import("./sync-engines-and-client-databases.js");
    const cached = [
      { table: "issues", where: { team: "web" } },
      { table: "issues", where: { assignee: "ana" }, limit: 50 },
    ];
    const queries = [
      { id: "q1", table: "issues", where: { team: "web", status: "open" } },
      { id: "q2", table: "issues", where: { assignee: "ana" }, limit: 20 },
      { id: "q3", table: "issues", where: { assignee: "ana", status: "open" }, limit: 20 },
      { id: "q4", table: "issues", where: { assignee: "ana" }, limit: 100 },
      { id: "q5", table: "comments", where: { team: "web" } },
      { id: "q6", table: "issues", where: { assignee: "ana", status: "open" }, limit: 10 },
      { id: "q7", table: "issues", where: {} },
      { id: "q8", table: "issues", where: { team: "api" } },
    ];
    expect(syncPlan(queries, cached)).toEqual({ fetch: ["q3", "q4", "q5", "q7"], local: ["q1", "q2", "q6", "q8"] });
  });

  it("never lets a limited query cover a narrower filter", async () => {
    // @ts-expect-error challenge
    const { syncPlan } = await import("./sync-engines-and-client-databases.js");
    expect(syncPlan([{ id: "a", table: "issues", where: { team: "web", status: "open" } }], [{ table: "issues", where: { team: "web" }, limit: 500 }])).toEqual({ fetch: ["a"], local: [] });
    expect(syncPlan([{ id: "b", table: "issues", where: { team: "web" }, limit: 5 }], [{ table: "issues", where: { team: "web" } }])).toEqual({ fetch: [], local: ["b"] });
  });
});
