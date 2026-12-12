import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

const NOW = 1_800_000_000;
const AGENT = "https://agent.example";
const input = (params: string, components = '"@authority" "signature-agent"') => `sig1=(${components});${params}`;
const good = `created=${NOW - 10};expires=${NOW + 290};keyid="kA1";alg="ed25519";nonce="n-1";tag="web-bot-auth"`;
const dir = new Map([[AGENT, ["kA1", "kA2"]]]);

describe("Challenge 1: check a Web Bot Auth signature's parameters", () => {
  it("accepts a well-formed signature input and names the agent and key", async () => {
    // @ts-expect-error challenge
    const { checkSignatureInput } = await import("./recognizing-agent-traffic.js");
    expect(checkSignatureInput({ signatureInput: input(good), signatureAgent: `"${AGENT}"` }, dir, NOW, new Set())).toEqual({
      ok: true,
      agent: AGENT,
      keyid: "kA1",
      label: "sig1",
    });
    expect(checkSignatureInput({ signatureInput: input(good, '"@target-uri" "signature-agent"'), signatureAgent: `"${AGENT}"` }, dir, NOW, new Set()).ok).toBe(true);
  });

  it("parses parameters in any order with spaces between inner-list items", async () => {
    // @ts-expect-error challenge
    const { checkSignatureInput } = await import("./recognizing-agent-traffic.js");
    const p = `tag="web-bot-auth";keyid="kA2";expires=${NOW + 60};created=${NOW}`;
    expect(checkSignatureInput({ signatureInput: `sig2=("signature-agent"  "@authority" "@method");${p}`, signatureAgent: `"${AGENT}"` }, dir, NOW, new Set())).toMatchObject({ ok: true, keyid: "kA2", label: "sig2" });
  });

  it("names the first rule a request breaks", async () => {
    // @ts-expect-error challenge
    const { checkSignatureInput } = await import("./recognizing-agent-traffic.js");
    const why = (si: string, now = NOW, seen = new Set<string>(), agent: string | null = `"${AGENT}"`) => {
      const r = checkSignatureInput({ signatureInput: si, signatureAgent: agent ?? undefined }, dir, now, seen);
      return r.ok ? "ok" : r.reason;
    };
    expect(why("not a signature")).toBe("malformed");
    expect(why(input(good.replace("web-bot-auth", "other")))).toBe("wrong tag");
    expect(why(input(good), NOW, new Set(), null)).toBe("no signature agent");
    expect(why(input(good, '"signature-agent"'))).toBe("authority not covered");
    expect(why(input(good, '"@authority"'))).toBe("signature agent not covered");
    expect(why(input(`keyid="kA1";tag="web-bot-auth";expires=${NOW + 5}`))).toBe("missing created or expires");
    expect(why(input(`created=${NOW};expires=${NOW + 86_401};keyid="kA1";tag="web-bot-auth"`))).toBe("window too long");
    expect(why(input(good), NOW - 71)).toBe("created in the future");
    expect(why(input(good), NOW + 291)).toBe("expired");
    expect(why(input(good), NOW, new Set(), '"https://other.example"')).toBe("unknown key");
    expect(why(input(good.replace("kA1", "kZ9")))).toBe("unknown key");
    expect(why(input(good), NOW, new Set(["https://agent.example n-1"]))).toBe("replayed");
  });

  it("remembers nonces so the same signature is accepted once", async () => {
    // @ts-expect-error challenge
    const { checkSignatureInput } = await import("./recognizing-agent-traffic.js");
    const seen = new Set<string>();
    const r = { signatureInput: input(good), signatureAgent: `"${AGENT}"` };
    expect(checkSignatureInput(r, dir, NOW, seen).ok).toBe(true);
    expect(checkSignatureInput(r, dir, NOW + 1, seen)).toEqual({ ok: false, reason: "replayed" });
  });
});

describe("Challenge 2: a key directory cache that follows rotations without being flooded", () => {
  it("re-fetches on an unknown keyid, at most once per negative-cache period", async () => {
    // @ts-expect-error challenge
    const { createDirectoryCache } = await import("./recognizing-agent-traffic.js");
    let keys = ["k1"];
    const fetched: number[] = [];
    const cache = createDirectoryCache((agent: string, now: number) => {
      fetched.push(now);
      return agent === AGENT ? keys : [];
    }, { ttl: 86_400, negativeTtl: 300 });
    expect(cache.has(AGENT, "k1", 0)).toBe(true);
    expect(cache.has(AGENT, "k1", 1_000)).toBe(true);
    keys = ["k1", "k2"];
    expect(cache.has(AGENT, "k2", 2_000)).toBe(true);
    expect(cache.has(AGENT, "evil", 2_010)).toBe(false);
    expect(cache.has(AGENT, "evil2", 2_200)).toBe(false);
    expect(cache.has(AGENT, "evil3", 2_301)).toBe(false);
    expect(fetched).toEqual([0, 2_000, 2_301]);
    keys = ["k3"];
    expect(cache.has(AGENT, "k1", 2_400)).toBe(true);
    expect(cache.has(AGENT, "k1", 2_301 + 86_400)).toBe(false);
    expect(fetched).toEqual([0, 2_000, 2_301, 88_701]);
  });

  it("property: an attacker sending random keyids causes at most one fetch per agent per negative-cache period", async () => {
    // @ts-expect-error challenge
    const { createDirectoryCache } = await import("./recognizing-agent-traffic.js");
    const rng = mulberry32(115);
    const agents = ["https://a.example", "https://b.example", "https://c.example"];
    const fetches = new Map<string, number>();
    const cache = createDirectoryCache((agent: string) => {
      fetches.set(agent, (fetches.get(agent) ?? 0) + 1);
      return ["real"];
    }, { ttl: 86_400, negativeTtl: 300 });
    let now = 0;
    for (let i = 0; i < 5_000; i++) {
      now += rng.int(0, 3);
      const a = agents[rng.int(0, 2)]!;
      const hit = cache.has(a, rng.next() < 0.5 ? "real" : `k${rng.int(0, 1e6)}`, now);
      expect(typeof hit).toBe("boolean");
    }
    for (const a of agents) expect(fetches.get(a)!).toBeLessThanOrEqual(Math.floor(now / 300) + 1);
  });
});
