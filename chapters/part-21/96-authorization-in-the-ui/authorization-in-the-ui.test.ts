import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { ACTIONS, LEADER_MS, POLICIES, PUSH_MS, STRATEGIES, Store, check, revocations, revoke, screen, workspace, type Tuple } from "./authorization-in-the-ui.js";

const t = (object: string, relation: string, subject: string): Tuple => ({ object, relation, subject });

describe("authorization in the UI", () => {
  it("follows implied relations, parent folders and nested groups", () => {
    const store = new Store([
      t("doc:a", "parent", "folder:f"),
      t("folder:f", "editor", "group:eng#member"),
      t("group:eng", "member", "group:web#member"),
      t("group:web", "member", "user:ana"),
      t("doc:a", "owner", "user:bo"),
    ]);
    expect(check(store, "doc:a", "viewer", "user:ana")).toBe(true);
    expect(check(store, "doc:a", "editor", "user:ana")).toBe(true);
    expect(check(store, "doc:a", "owner", "user:ana")).toBe(false);
    expect(check(store, "doc:a", "viewer", "user:bo")).toBe(true);
    expect(check(store, "doc:a", "viewer", "user:cy")).toBe(false);
  });

  it("terminates on group cycles without caching a wrong answer", () => {
    const store = new Store([t("group:a", "member", "group:b#member"), t("group:a", "member", "user:u"), t("group:b", "member", "group:a#member")]);
    const memo = new Map<string, boolean>();
    expect(check(store, "group:a", "member", "user:u", memo)).toBe(true);
    expect(check(store, "group:b", "member", "user:u", memo)).toBe(true);
    expect(check(store, "group:b", "member", "user:v", memo)).toBe(false);
  });

  it("a batched check gets every button right, bundled roles do not", () => {
    const ws = workspace(mulberry32(1), 60, 300, 40);
    const docs = ws.docs.slice(0, 20);
    for (const u of ws.users.slice(0, 10)) {
      const batch = screen(ws, docs, u, STRATEGIES[2]);
      expect(batch.shownDenied + batch.hiddenAllowed).toBe(0);
      expect(batch.requests).toBe(1);
      expect(screen(ws, docs, u, STRATEGIES[1]).requests).toBe(80);
    }
    const errors = ws.users.reduce((n, u) => { const c = screen(ws, docs, u, STRATEGIES[0]); return n + c.shownDenied + c.hiddenAllowed; }, 0);
    expect(errors).toBeGreaterThan(0);
  });

  it("pushes revocations in 300 ms and never leaks with a token or the leader", () => {
    for (const r of revocations(mulberry32(2), 100)) {
      expect(revoke(r, POLICIES[2]).staleMs).toBeLessThanOrEqual(PUSH_MS);
      expect(revoke(r, POLICIES[3]).leaked).toBe(false);
      expect(revoke(r, POLICIES[4])).toMatchObject({ leaked: false, checkMs: LEADER_MS });
      expect(revoke(r, POLICIES[0]).leaked).toBe(revoke(r, POLICIES[2]).leaked);
    }
  });

  it("property: a shared memo never changes an answer and never reads more than separate checks", () => {
    for (let seed = 0; seed < 15; seed++) {
      const rng = mulberry32(seed);
      const ws = workspace(rng, 40, 120, 30);
      const shared = new Store(ws.tuples);
      const separate = new Store(ws.tuples);
      const memo = new Map<string, boolean>();
      for (let k = 0; k < 60; k++) {
        const doc = ws.docs[rng.int(0, ws.docs.length - 1)]!;
        const user = ws.users[rng.int(0, ws.users.length - 1)]!;
        const rel = Object.values(ACTIONS)[rng.int(0, 3)]!;
        expect(check(shared, doc.id, rel, user, memo)).toBe(check(separate, doc.id, rel, user));
      }
      expect(shared.reads).toBeLessThanOrEqual(separate.reads);
    }
  });
});
