import { describe, expect, it } from "vitest";

const actions = [
  {
    id: "issue.delete",
    title: "Delete issue",
    description: "Delete an issue and its comments.",
    params: [{ name: "issueId", type: "string", required: true }],
    permission: "issue:delete",
    views: ["issue"],
    effect: "irreversible",
  },
  {
    id: "issue.assign",
    title: "Assign issue",
    description: "Assign an issue to a person.",
    params: [
      { name: "issueId", type: "string", required: true },
      { name: "assignee", type: "string", required: true, description: "A username" },
      { name: "notify", type: "boolean" },
    ],
    permission: "issue:edit",
    views: ["issue", "board"],
    effect: "write",
  },
  {
    id: "board/search issues",
    title: "Search issues",
    description: "Find issues by text and state.",
    params: [
      { name: "text", type: "string" },
      { name: "state", type: "string", enum: ["open", "closed"] },
    ],
    permission: "issue:read",
    views: ["*"],
    effect: "read",
  },
];

describe("Challenge 1 — declare the tools a person may use in this view", () => {
  it("builds schemas and annotations, filtered by permission and view, sorted by name", async () => {
    // @ts-expect-error challenge
    const { toolsFromActions } = await import("./apps-that-agents-can-use.js");
    expect(toolsFromActions(actions, { permissions: ["issue:read", "issue:edit"], view: "board" })).toEqual([
      {
        name: "board_search_issues",
        title: "Search issues",
        description: "Find issues by text and state.",
        inputSchema: { type: "object", properties: { text: { type: "string" }, state: { type: "string", enum: ["open", "closed"] } }, additionalProperties: false },
        annotations: { readOnlyHint: true, consequentialHint: false },
      },
      {
        name: "issue.assign",
        title: "Assign issue",
        description: "Assign an issue to a person.",
        inputSchema: {
          type: "object",
          properties: { issueId: { type: "string" }, assignee: { type: "string", description: "A username" }, notify: { type: "boolean" } },
          required: ["issueId", "assignee"],
          additionalProperties: false,
        },
        annotations: { readOnlyHint: false, consequentialHint: false },
      },
    ]);
  });

  it("marks irreversible actions consequential, includes every view when none is given, and rejects clashing names", async () => {
    // @ts-expect-error challenge
    const { toolsFromActions } = await import("./apps-that-agents-can-use.js");
    const all = toolsFromActions(actions, { permissions: ["issue:read", "issue:edit", "issue:delete"] });
    expect(all.map((t: { name: string }) => t.name)).toEqual(["board_search_issues", "issue.assign", "issue.delete"]);
    expect(all[2].annotations).toEqual({ readOnlyHint: false, consequentialHint: true });
    expect(toolsFromActions(actions, { permissions: [], view: "issue" })).toEqual([]);
    expect(toolsFromActions([{ ...actions[2]!, id: "x".repeat(200) }], { permissions: ["issue:read"] })[0].name).toHaveLength(128);
    expect(() => toolsFromActions([actions[2], { ...actions[2]!, id: "board/search+issues" }], { permissions: ["issue:read"] })).toThrow(/board_search_issues/);
  });
});

const sign = (base: string, key: string) => btoa(`${key}:${base}`);
const verify = (base: string, sig: string, key: string) => sig === sign(base, key);
const directory = { "https://agent.example": { k1: "secret-1" } };
const NOW = 1_800_000_000;
const signed = (over: { components?: string; created?: number; expires?: number; tag?: string; keyid?: string; agentHeader?: string; path?: string } = {}) => {
  const components = over.components ?? '"@authority" "@method" "@path" "signature-agent"';
  const params = `(${components});created=${over.created ?? NOW - 10};expires=${over.expires ?? NOW + 50};keyid="${over.keyid ?? "k1"}";tag="${over.tag ?? "web-bot-auth"}"`;
  const agentHeader = over.agentHeader ?? 'sig1="https://agent.example"';
  const values: Record<string, string> = { "@authority": "shop.example", "@method": "POST", "@path": "/cart", "signature-agent": agentHeader };
  const base = [...components.matchAll(/"([^"]+)"/g)].map((m) => `"${m[1]}": ${values[m[1]!]}`).concat(`"@signature-params": ${params}`).join("\n");
  return {
    method: "POST",
    authority: "shop.example",
    path: over.path ?? "/cart",
    headers: { "signature-input": `sig1=${params}`, signature: `sig1=:${sign(base, "secret-1")}:`, "signature-agent": agentHeader },
  };
};

describe("Challenge 2 — verify an agent's signed request", () => {
  it("accepts a valid signature, in the dictionary or the older bare form of Signature-Agent", async () => {
    // @ts-expect-error challenge
    const { verifyAgent } = await import("./apps-that-agents-can-use.js");
    expect(verifyAgent(signed(), directory, NOW, verify)).toEqual({ ok: true, agent: "https://agent.example" });
    expect(verifyAgent(signed({ agentHeader: '"https://agent.example"' }), directory, NOW, verify)).toEqual({ ok: true, agent: "https://agent.example" });
    let seen = "";
    verifyAgent(signed({ components: '"@authority" "signature-agent"' }), directory, NOW, (b: string, s: string, k: string) => ((seen = b), verify(b, s, k)));
    expect(seen).toBe(`"@authority": shop.example\n"signature-agent": sig1="https://agent.example"\n"@signature-params": ("@authority" "signature-agent");created=${NOW - 10};expires=${NOW + 50};keyid="k1";tag="web-bot-auth"`);
  });

  it("rejects requests that are unsigned, stale, mislabelled, under-covered, from unknown keys or altered", async () => {
    // @ts-expect-error challenge
    const { verifyAgent } = await import("./apps-that-agents-can-use.js");
    const reason = (r: { method: string; authority: string; path: string; headers: Record<string, string> }, now = NOW) => verifyAgent(r, directory, now, verify).reason;
    expect(reason({ ...signed(), headers: {} })).toBe("unsigned");
    expect(reason(signed({ tag: "other" }))).toBe("wrong tag");
    expect(reason(signed(), NOW + 100)).toBe("expired");
    expect(reason(signed({ created: NOW + 30, expires: NOW + 90 }))).toBe("not yet valid");
    expect(reason(signed({ created: NOW - 10, expires: NOW + 90_000 }))).toBe("lifetime over 24 hours");
    expect(reason(signed({ components: '"@method" "@path" "signature-agent"' }))).toBe("authority not covered");
    expect(reason(signed({ components: '"@authority" "@path"' }))).toBe("signature-agent not covered");
    expect(reason(signed({ keyid: "k9" }))).toBe("unknown key");
    expect(reason(signed({ agentHeader: 'sig1="https://other.example"' }))).toBe("unknown agent");
    expect(reason({ ...signed(), path: "/admin" })).toBe("bad signature");
  });
});
