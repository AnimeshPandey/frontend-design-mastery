import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { HANDLERS, SANDBOX, accepts, connect, contractOk, fleet, traffic } from "./agent-protocol-landscape.js";

describe("agent protocol landscape", () => {
  it("negotiates a common version and falls back to text without the UI extension", () => {
    const client = { versions: ["2025-11-25", "2026-07-28"], ui: false };
    const server = { versions: ["2025-06-18", "2025-11-25"], ui: true };
    expect(connect({ client, server }, "send the newest version, assume features")).toEqual({ works: false, fallback: false, silent: true, roundTrips: 1 });
    expect(connect({ client, server }, "negotiate version and extensions")).toEqual({ works: true, fallback: true, silent: false, roundTrips: 2 });
    expect(connect({ client: { versions: ["2026-07-28"], ui: true }, server: { versions: ["2025-06-18"], ui: true } }, "negotiate version and extensions")).toMatchObject({ works: false, silent: false });
  });

  it("checks the contract and the source window, not just the origin", () => {
    const modes = ["inline"];
    expect(contractOk({ jsonrpc: "2.0", id: 1, method: "ui/open-link", params: { url: "https://a.example" } }, modes)).toBe(true);
    expect(contractOk({ jsonrpc: "2.0", id: 1, method: "ui/open-link", params: { url: "javascript:x" } }, modes)).toBe(false);
    expect(contractOk({ jsonrpc: "2.0", id: 1, method: "ui/request-display-mode", params: { mode: "fullscreen" } }, modes)).toBe(false);
    expect(contractOk({ jsonrpc: "1.0", id: 1, method: "ping" }, modes)).toBe(false);
    const fromB = { kind: "x", origin: SANDBOX, source: "app B" as const, data: { jsonrpc: "2.0", id: 1, method: "ping" }, legit: false };
    expect(accepts("check the origin", fromB, modes)).toBe(true);
    expect(accepts("check the source window", fromB, modes)).toBe(false);
  });

  it("property: negotiation never fails silently and the full check acts on exactly the good messages", () => {
    for (let seed = 0; seed < 30; seed++) {
      for (const p of fleet(mulberry32(seed), 100)) {
        const s = connect(p, "negotiate version and extensions");
        expect(s.silent).toBe(false);
        expect(s.works).toBe(p.client.versions.some((v) => p.server.versions.includes(v)));
      }
      for (const m of traffic(mulberry32(seed), 200)) expect(accepts(HANDLERS[3], m, ["inline", "fullscreen"])).toBe(m.legit);
    }
  });
});
