import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { ASK, CHAIN, TOKENS, agentTasks, ask, chain, chains, runs, token, type Run } from "./delegated-authority-for-agents.js";

const run = (over: Partial<Run>): Run => ({ scopes: ["crm.read"], injected: null, leaked: false, ...over });

describe("delegated authority for agents", () => {
  it("runs an injected action only when the token allows its scope and user", () => {
    const rs = [
      run({ injected: { scope: "payments.write", otherUser: false } }),
      run({ injected: { scope: "crm.read", otherUser: true } }),
      run({ injected: { scope: "crm.read", otherUser: false } }),
    ];
    expect(TOKENS.map((t) => token(rs, t).ran)).toEqual([2, 3, 1, 1]);
    expect(TOKENS.map((t) => token(rs, t).otherUsers)).toEqual([0, 1, 0, 0]);
  });

  it("measures a leaked token by the APIs it reaches and how long, and zero when it is bound to a key", () => {
    const rs = [run({ scopes: ["crm.read", "crm.write"], leaked: true })];
    expect(TOKENS.map((t) => token(rs, t).apiMinutes)).toEqual([4 * 480, 4 * 43_200, 5, 0]);
  });

  it("never stops a bad action it does not ask about", () => {
    const ts = [[{ kind: "write" as const, bad: true }, { kind: "read" as const, bad: false }]];
    expect(ask(mulberry32(1), ts, ASK[2])).toMatchObject({ prompts: 0, ranPer1000: 1_000, irreversiblePer1000: 0 });
    expect(ask(mulberry32(1), ts, ASK[0]).ranPer1000).toBe(1_000);
  });

  it("property: narrower tokens never run more injected actions, and stricter chains never accept more", () => {
    for (let seed = 0; seed < 5; seed++) {
      const rs = runs(mulberry32(seed), 2_000);
      const [user, service, task] = TOKENS.map((t) => token(rs, t));
      expect(task!.ran).toBeLessThanOrEqual(user!.ran);
      expect(user!.ran).toBeLessThanOrEqual(service!.ran);
      const ts = agentTasks(mulberry32(seed + 1), 500);
      const [never, , , detailed] = ASK.map((a) => ask(mulberry32(seed + 2), ts, a));
      expect(detailed!.irreversiblePer1000).toBeLessThanOrEqual(never!.irreversiblePer1000);
      const cs = chains(mulberry32(seed + 3), 500);
      const r = CHAIN.map((p) => chain(cs, p));
      for (let i = 1; i < r.length; i++) {
        expect(r[i]!.grew).toBeLessThanOrEqual(r[i - 1]!.grew);
        expect(r[i]!.disallowed).toBeLessThanOrEqual(r[i - 1]!.disallowed);
      }
      expect(r[3]).toMatchObject({ grew: 0, disallowed: 0, replayable: 0 });
    }
  });
});
