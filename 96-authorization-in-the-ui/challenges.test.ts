import { describe, expect, it } from "vitest";

const chainTuples = () => {
  const ts = ["group:eng#member@group:web#member", "group:web#member@user:ana", "group:web#member@group:eng#member", "folder:c0#editor@group:eng#member"];
  for (let d = 1; d < 6; d++) ts.push(`folder:c${d}#parent@folder:c${d - 1}`);
  for (let i = 0; i < 50; i++) ts.push(`doc:x${i}#parent@folder:c5`, `doc:x${i}#owner@user:bo`);
  ts.push("doc:x7#viewer@user:cy");
  return ts;
};

describe("Challenge 1 — batched permission checks over relationship tuples", () => {
  it("answers view, edit, share and delete through parents, nested groups and implied relations", async () => {
    // @ts-expect-error challenge
    const { checkBatch } = await import("./authorization-in-the-ui.js");
    const { allowed } = checkBatch(chainTuples(), ["doc:x0#view@user:ana", "doc:x0#edit@user:ana", "doc:x0#share@user:ana", "doc:x0#delete@user:ana", "doc:x3#delete@user:bo", "doc:x3#view@user:bo", "doc:x7#view@user:cy", "doc:x8#view@user:cy", "doc:x7#edit@user:cy", "doc:x9#view@user:dan"]);
    expect(allowed).toEqual([true, true, false, false, true, true, true, false, false, false]);
  });

  it("terminates on a group cycle and still finds members on either side", async () => {
    // @ts-expect-error challenge
    const { checkBatch } = await import("./authorization-in-the-ui.js");
    const tuples = ["group:a#member@group:b#member", "group:a#member@user:u", "group:b#member@group:a#member", "doc:d#viewer@group:b#member"];
    expect(checkBatch(tuples, ["doc:d#view@user:u", "doc:d#view@user:v", "doc:d#edit@user:u"]).allowed).toEqual([true, false, false]);
  });

  it("looks up each object and relation at most once per batch", async () => {
    // @ts-expect-error challenge
    const { checkBatch } = await import("./authorization-in-the-ui.js");
    const checks = Array.from({ length: 50 }, (_, i) => ["view", "edit", "share", "delete"].map((a) => `doc:x${i}#${a}@user:ana`)).flat();
    const { allowed, reads } = checkBatch(chainTuples(), checks);
    expect(allowed.filter(Boolean)).toHaveLength(100);
    expect(reads).toBeLessThanOrEqual(230);
  });
});

describe("Challenge 2 — stale decisions from a client permission cache", () => {
  const events = [
    { t: 0, type: "grant", user: "ana", object: "doc:a", action: "edit" },
    { t: 1_000, type: "show", user: "ana", object: "doc:a", action: "edit" },
    { t: 2_000, type: "show", user: "bo", object: "doc:a", action: "edit" },
    { t: 3_000, type: "grant", user: "bo", object: "doc:a", action: "edit" },
    { t: 4_000, type: "show", user: "bo", object: "doc:a", action: "edit" },
    { t: 5_000, type: "revoke", user: "ana", object: "doc:a", action: "edit" },
    { t: 6_000, type: "show", user: "bo", object: "doc:a", action: "edit" },
    { t: 10_000, type: "show", user: "ana", object: "doc:a", action: "edit" },
    { t: 61_000, type: "show", user: "ana", object: "doc:a", action: "edit" },
    { t: 62_000, type: "grant", user: "ana", object: "doc:a", action: "edit" },
    { t: 65_000, type: "show", user: "ana", object: "doc:a", action: "edit" },
    { t: 70_000, type: "show", user: "ana", object: "doc:a", action: "edit" },
  ];

  it("reports buttons shown after a revoke and hidden after a grant, with a time-to-live cache", async () => {
    // @ts-expect-error challenge
    const { staleDecisions } = await import("./authorization-in-the-ui.js");
    expect(staleDecisions(events, { ttlMs: 60_000, pushRevokes: false })).toEqual({ shownDenied: [10_000], hiddenAllowed: [4_000, 6_000, 65_000, 70_000] });
  });

  it("clears only the revoked person's decisions for that object when revocations are pushed", async () => {
    // @ts-expect-error challenge
    const { staleDecisions } = await import("./authorization-in-the-ui.js");
    expect(staleDecisions(events, { ttlMs: 60_000, pushRevokes: true })).toEqual({ shownDenied: [], hiddenAllowed: [4_000, 6_000, 65_000] });
  });
});
