import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

type Actor = { sub: string; act?: Actor };
type Token = { sub: string; scope: string[]; aud: string[]; exp: number; act?: Actor; may_act?: string[] };

const NOW = 1_800_000_000;
const ISSUED = "urn:ietf:params:oauth:token-type:access_token";
const policy = {
  resources: { "crm-agent": ["crm.read", "crm.write", "mail.send"], "crm-api": ["crm.read", "crm.write"], "mail-api": ["mail.read", "mail.send"] },
  maxLifetime: 300,
  maxDepth: 2,
};
const root: Token = { sub: "ana", scope: ["crm.read", "crm.write", "mail.send", "payments.write"], aud: ["assistant"], exp: NOW + 3_600, may_act: ["assistant"] };
const t1: Token = { sub: "ana", scope: ["crm.read"], aud: ["crm-agent"], exp: NOW + 300, act: { sub: "assistant" }, may_act: ["crm-agent"] };
const t2: Token = { sub: "ana", scope: ["crm.read"], aud: ["crm-api"], exp: NOW + 60, act: { sub: "crm-agent", act: { sub: "assistant" } } };

describe("Challenge 1 — exchange a token for a narrower one that names the agent", () => {
  it("issues a token for one resource, the asked scopes, a capped lifetime and a nested act claim", async () => {
    // @ts-expect-error challenge
    const { exchange } = await import("./delegated-authority-for-agents.js");
    expect(exchange(root, { actor: "assistant", resource: "crm-agent", scope: ["crm.read"], mayAct: ["crm-agent"] }, policy, NOW)).toEqual({ token: t1, issued_token_type: ISSUED });
    expect(exchange(t1, { actor: "crm-agent", resource: "crm-api", lifetime: 60 }, policy, NOW)).toEqual({ token: t2, issued_token_type: ISSUED });
    expect(exchange(root, { actor: "assistant", resource: "crm-api" }, policy, NOW).token).toEqual({
      sub: "ana",
      scope: ["crm.read", "crm.write"],
      aud: ["crm-api"],
      exp: NOW + 300,
      act: { sub: "assistant" },
    });
    expect(exchange({ ...root, exp: NOW + 100 }, { actor: "assistant", resource: "crm-api", lifetime: 9_999 }, policy, NOW).token.exp).toBe(NOW + 100);
  });

  it("refuses expired, misdirected, unapproved, unknown, too-deep and wider requests", async () => {
    // @ts-expect-error challenge
    const { exchange } = await import("./delegated-authority-for-agents.js");
    const err = (s: Token, r: object, p = policy) => exchange(s, r, p, NOW).error;
    expect(err({ ...root, exp: NOW }, { actor: "assistant", resource: "crm-api" })).toBe("invalid_grant");
    expect(err(root, { actor: "mallory", resource: "crm-api" })).toBe("invalid_grant");
    expect(err({ ...root, aud: ["assistant", "helper"] }, { actor: "helper", resource: "crm-api" })).toBe("unauthorized_client");
    expect(err({ ...root, may_act: undefined }, { actor: "assistant", resource: "crm-api" })).toBe("unauthorized_client");
    expect(err(root, { actor: "assistant", resource: "payments-api" })).toBe("invalid_target");
    expect(err(t1, { actor: "crm-agent", resource: "crm-api" }, { ...policy, maxDepth: 1 })).toBe("invalid_request");
    expect(err(root, { actor: "assistant", resource: "crm-api", scope: ["payments.write"] })).toBe("invalid_scope");
    expect(err(t1, { actor: "crm-agent", resource: "crm-api", scope: ["crm.write"] })).toBe("invalid_scope");
    expect(err(t1, { actor: "crm-agent", resource: "mail-api" })).toBe("invalid_scope");
  });

  it("property: an exchanged token never has more scope, a later expiry or another subject, and its chain checks out", async () => {
    // @ts-expect-error challenge
    const { exchange, chainValid } = await import("./delegated-authority-for-agents.js");
    const rng = mulberry32(109);
    const resources = Object.keys(policy.resources);
    for (let t = 0; t < 200; t++) {
      const chain: Token[] = [{ ...root, exp: NOW + rng.int(1, 3_600) }];
      let actor = "assistant";
      for (let hop = 0; hop < 3; hop++) {
        const resource = resources[rng.int(0, resources.length - 1)]!;
        const scope = rng.next() < 0.5 ? undefined : [["crm.read", "crm.write", "mail.send", "mail.read"][rng.int(0, 3)]!];
        const r = exchange(chain[chain.length - 1]!, { actor, resource, scope, lifetime: rng.int(1, 600), mayAct: [resource] }, policy, NOW);
        if (r.error) break;
        const [prev, next] = [chain[chain.length - 1]!, r.token as Token];
        expect(next.scope.every((s) => prev.scope.includes(s))).toBe(true);
        expect(next.exp).toBeLessThanOrEqual(prev.exp);
        expect(next.sub).toBe("ana");
        expect(next.aud).toEqual([resource]);
        chain.push(next);
        actor = resource;
      }
      expect(chainValid(chain, NOW).ok).toBe(true);
    }
  });
});

describe("Challenge 2 — check a delegation chain hop by hop", () => {
  it("accepts a chain where every hop narrows, and lists the agents in order", async () => {
    // @ts-expect-error challenge
    const { chainValid } = await import("./delegated-authority-for-agents.js");
    expect(chainValid([root, t1, t2], NOW)).toEqual({ ok: true, actors: ["assistant", "crm-agent"] });
    expect(chainValid([root], NOW)).toEqual({ ok: true, actors: [] });
    expect(() => chainValid([], NOW)).toThrow(RangeError);
  });

  it("names the first hop that breaks the chain", async () => {
    // @ts-expect-error challenge
    const { chainValid } = await import("./delegated-authority-for-agents.js");
    const at = (c: Token[], now = NOW) => {
      const r = chainValid(c, now);
      return r.ok ? "ok" : `${r.hop}: ${r.reason}`;
    };
    expect(at([root, t1, t2], NOW + 60)).toBe("2: expired");
    expect(at([{ ...root, act: { sub: "x" } }, t1])).toBe("0: act chain broken");
    expect(at([root, t1, { ...t2, sub: "bo" }])).toBe("2: subject changed");
    expect(at([root, t1, { ...t2, act: { sub: "crm-agent" } }])).toBe("2: act chain broken");
    expect(at([root, t1, { ...t2, act: { sub: "mail-agent", act: { sub: "assistant" } } }])).toBe("2: not the audience");
    expect(at([root, { ...t1, may_act: ["mail-agent"] }, t2])).toBe("2: actor not allowed");
    expect(at([root, { ...t1, may_act: undefined }, t2])).toBe("2: actor not allowed");
    expect(at([root, t1, { ...t2, scope: ["crm.read", "crm.write"] }])).toBe("2: scope widened");
    expect(at([root, t1, { ...t2, exp: NOW + 301 }])).toBe("2: lifetime extended");
    expect(at([root, { ...t1, scope: ["payments.write", "admin"] }, t2])).toBe("1: scope widened");
  });
});
