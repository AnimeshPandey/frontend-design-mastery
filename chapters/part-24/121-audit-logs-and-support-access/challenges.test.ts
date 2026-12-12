import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const events = [
  { at: 100, actor: "ana", action: "invoice.update", target: "inv-1" },
  { at: 160, actor: "sam@support", onBehalfOf: "ana", action: "invoice.read", target: "inv-1" },
  { at: 220, actor: "bo", action: "export.create", target: "customers" },
  { at: 300, actor: "ana", action: "user.disable", target: "cy" },
];

describe("Challenge 1: a hash-chained audit log and its verifier", () => {
  it("chains records and verifies an untouched log", async () => {
    // @ts-expect-error challenge
    const { chainAudit, verifyAudit } = await import("./audit-logs-and-support-access.js");
    const log = chainAudit(events, sha256);
    expect(log.map((r: { seq: number }) => r.seq)).toEqual([1, 2, 3, 4]);
    expect(log[0].prev).toBe("");
    expect(log[1].prev).toBe(log[0].hash);
    expect(log[0].hash).toBe(sha256(JSON.stringify([1, "", 100, "ana", null, "invoice.update", "inv-1"])));
    expect(log[1].hash).toBe(sha256(JSON.stringify([2, log[0].hash, 160, "sam@support", "ana", "invoice.read", "inv-1"])));
    expect(verifyAudit(log, sha256)).toEqual({ ok: true, head: { seq: 4, hash: log[3].hash } });
    expect(verifyAudit([], sha256)).toEqual({ ok: true, head: { seq: 0, hash: "" } });
  });

  it("finds edits, deletions and renumbering", async () => {
    // @ts-expect-error challenge
    const { chainAudit, verifyAudit } = await import("./audit-logs-and-support-access.js");
    const log = chainAudit(events, sha256);
    expect(verifyAudit(log.map((r: object, i: number) => (i === 2 ? { ...r, target: "nothing" } : r)), sha256)).toEqual({ ok: false, seq: 3, reason: "hash mismatch" });
    expect(verifyAudit([log[0], log[1], log[3]], sha256)).toEqual({ ok: false, seq: 3, reason: "sequence gap" });
    expect(verifyAudit([log[0], log[1], { ...log[3], seq: 3 }], sha256)).toEqual({ ok: false, seq: 3, reason: "broken link" });
  });

  it("needs a checkpoint kept elsewhere to catch a rewritten or truncated log", async () => {
    // @ts-expect-error challenge
    const { chainAudit, verifyAudit } = await import("./audit-logs-and-support-access.js");
    const log = chainAudit(events, sha256);
    const checkpoint = { seq: 4, hash: log[3].hash };
    const rewritten = chainAudit(events.filter((_, i) => i !== 2), sha256);
    expect(verifyAudit(rewritten, sha256).ok).toBe(true);
    expect(verifyAudit(rewritten, sha256, checkpoint)).toEqual({ ok: false, seq: 4, reason: "missing records" });
    const edited = chainAudit(events.map((e, i) => (i === 2 ? { ...e, target: "nothing" } : e)), sha256);
    expect(verifyAudit(edited, sha256, checkpoint)).toEqual({ ok: false, seq: 4, reason: "checkpoint mismatch" });
    expect(verifyAudit(log.slice(0, 3), sha256, checkpoint)).toEqual({ ok: false, seq: 4, reason: "missing records" });
    expect(verifyAudit(log, sha256, { seq: 2, hash: log[1].hash })).toEqual({ ok: true, head: { seq: 4, hash: log[3].hash } });
  });

  it("property: changing any one field of any record is caught", async () => {
    // @ts-expect-error challenge
    const { chainAudit, verifyAudit } = await import("./audit-logs-and-support-access.js");
    const rng = mulberry32(121);
    const fields = ["at", "actor", "onBehalfOf", "action", "target", "prev", "hash", "seq"] as const;
    for (let round = 0; round < 200; round++) {
      const evs = Array.from({ length: rng.int(1, 12) }, (_, i) => ({ at: i * 10, actor: `u${rng.int(0, 3)}`, action: "x", target: `t${rng.int(0, 9)}` }));
      const log = chainAudit(evs, sha256);
      const i = rng.int(0, log.length - 1);
      const f = fields[rng.int(0, fields.length - 1)]!;
      const changed = log.map((r: Record<string, unknown>, k: number) => (k === i ? { ...r, [f]: typeof r[f] === "number" ? (r[f] as number) + 1 : `${String(r[f] ?? "")}!` } : r));
      expect(verifyAudit(changed, sha256).ok).toBe(false);
    }
  });
});

const grant = (over: object) => ({ id: "g1", engineer: "sam", tenant: "acme", resources: ["invoices/*"], actions: ["read"], start: 100, end: 100 + 4 * 3_600, approvedBy: "ana", ...over });
const request = (over: object = {}) => ({ engineer: "sam", tenant: "acme", resource: "invoices/inv-1", action: "read", ...over });

describe("Challenge 2: check a support engineer's access against time-boxed grants", () => {
  it("allows only within an approved grant's scope, actions and time", async () => {
    // @ts-expect-error challenge
    const { checkSupportAccess } = await import("./audit-logs-and-support-access.js");
    const gs = [grant({})];
    expect(checkSupportAccess(request(), gs, 200)).toEqual({ allow: true, grant: "g1", alert: false });
    expect(checkSupportAccess(request(), gs, 50)).toEqual({ allow: false, reason: "not yet" });
    expect(checkSupportAccess(request(), gs, 100 + 4 * 3_600)).toEqual({ allow: false, reason: "expired" });
    expect(checkSupportAccess(request(), [grant({ revokedAt: 150 })], 200)).toEqual({ allow: false, reason: "revoked" });
    expect(checkSupportAccess(request({ resource: "payroll/p-1" }), gs, 200)).toEqual({ allow: false, reason: "out of scope" });
    expect(checkSupportAccess(request({ resource: "invoices" }), gs, 200)).toEqual({ allow: false, reason: "out of scope" });
    expect(checkSupportAccess(request({ resource: "invoices/../payroll/p-1" }), gs, 200)).toEqual({ allow: false, reason: "out of scope" });
    expect(checkSupportAccess(request({ action: "write" }), gs, 200)).toEqual({ allow: false, reason: "action not allowed" });
    expect(checkSupportAccess(request({ tenant: "globex" }), gs, 200)).toEqual({ allow: false, reason: "no grant" });
    expect(checkSupportAccess(request({ resource: "invoices/inv-1" }), [grant({ resources: ["invoices/inv-1"] })], 200).allow).toBe(true);
  });

  it("allows break-glass with a reason, and raises an alert", async () => {
    // @ts-expect-error challenge
    const { checkSupportAccess } = await import("./audit-logs-and-support-access.js");
    expect(checkSupportAccess(request(), [grant({ approvedBy: undefined })], 200)).toEqual({ allow: false, reason: "not approved" });
    expect(checkSupportAccess(request(), [grant({ approvedBy: undefined, breakGlass: "  " })], 200)).toEqual({ allow: false, reason: "not approved" });
    expect(checkSupportAccess(request(), [grant({ approvedBy: undefined, breakGlass: "INC-42: payments down" })], 200)).toEqual({ allow: true, grant: "g1", alert: true });
  });

  it("uses the first grant that allows, and otherwise reports the one that came closest", async () => {
    // @ts-expect-error challenge
    const { checkSupportAccess } = await import("./audit-logs-and-support-access.js");
    const gs = [grant({ id: "old", end: 150 }), grant({ id: "narrow", resources: ["invoices/inv-1"] }), grant({ id: "wide", resources: ["invoices/*", "customers/*"] })];
    expect(checkSupportAccess(request(), gs, 200)).toEqual({ allow: true, grant: "narrow", alert: false });
    expect(checkSupportAccess(request({ resource: "customers/c-9" }), gs, 200)).toEqual({ allow: true, grant: "wide", alert: false });
    expect(checkSupportAccess(request({ resource: "payroll/p-1" }), gs, 200)).toEqual({ allow: false, reason: "out of scope" });
    expect(checkSupportAccess(request({ action: "write" }), gs, 200)).toEqual({ allow: false, reason: "action not allowed" });
    expect(checkSupportAccess(request(), [grant({ end: 150 }), grant({ start: 300 })], 200)).toEqual({ allow: false, reason: "expired" });
  });

  it("property: more grants never deny, and revoking every grant always does", async () => {
    // @ts-expect-error challenge
    const { checkSupportAccess } = await import("./audit-logs-and-support-access.js");
    const rng = mulberry32(1210);
    const pick = <T>(xs: readonly T[]) => xs[rng.int(0, xs.length - 1)]!;
    for (let round = 0; round < 300; round++) {
      const gs = Array.from({ length: rng.int(0, 4) }, (_, i) =>
        grant({ id: `g${i}`, engineer: pick(["sam", "lee"]), resources: [pick(["invoices/*", "invoices/inv-1", "customers/*"])], actions: [pick(["read", "write"])], start: rng.int(0, 300), end: rng.int(200, 600), approvedBy: rng.next() < 0.8 ? "ana" : undefined }),
      );
      const req = request({ engineer: pick(["sam", "lee"]), resource: pick(["invoices/inv-1", "customers/c-1", "payroll/p-1"]), action: pick(["read", "write"]) });
      const now = rng.int(0, 600);
      const base = checkSupportAccess(req, gs, now);
      if (base.allow) expect(checkSupportAccess(req, [...gs, grant({ id: "extra", resources: ["x"] })], now).allow).toBe(true);
      expect(checkSupportAccess(req, gs.map((g) => ({ ...g, revokedAt: 0 })), now).allow).toBe(false);
    }
  });
});
