import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

const PATCH = "urn:ietf:params:scim:api:messages:2.0:PatchOp";
const body = (...Operations: unknown[]) => ({ schemas: [PATCH], Operations });
const user = () => ({ id: "u1", userName: "ana@corp.example", active: true, displayName: "Ana", name: { givenName: "Ana", familyName: "Ruiz" } });
const group = () => ({ id: "g1", displayName: "Finance", members: [{ value: "u1" }, { value: "u2" }] });

describe("Challenge 1: apply a SCIM PATCH, including the forms Entra sends by default", () => {
  it("disables a user sent either way", async () => {
    // @ts-expect-error challenge
    const { applyPatch } = await import("./sso-scim-and-deprovisioning.js");
    expect(applyPatch(user(), body({ op: "Replace", path: "active", value: "False" }))).toEqual({ ok: true, resource: { ...user(), active: false } });
    expect(applyPatch(user(), body({ op: "replace", value: { active: false, "name.givenName": "Ana María" } }))).toEqual({
      ok: true,
      resource: { ...user(), active: false, name: { givenName: "Ana María", familyName: "Ruiz" } },
    });
    expect(applyPatch(user(), body({ op: "replace", path: "active", value: "TRUE" }))).toEqual({ ok: true, resource: user() });
  });

  it("adds and removes group members in both styles", async () => {
    // @ts-expect-error challenge
    const { applyPatch } = await import("./sso-scim-and-deprovisioning.js");
    const added = applyPatch(group(), body({ op: "Add", path: "members", value: [{ value: "u2" }, { value: "u3" }] }));
    expect(added.resource.members).toEqual([{ value: "u1" }, { value: "u2" }, { value: "u3" }]);
    expect(applyPatch(group(), body({ op: "Remove", path: "members", value: [{ value: "u2" }] })).resource.members).toEqual([{ value: "u1" }]);
    expect(applyPatch(group(), body({ op: "remove", path: 'members[value eq "u1"]' })).resource.members).toEqual([{ value: "u2" }]);
    expect(applyPatch(group(), body({ op: "remove", path: 'members[value eq "u9"]' })).resource.members).toEqual(group().members);
    expect(applyPatch(group(), body({ op: "remove", path: "members" })).resource.members).toEqual([]);
  });

  it("refuses what it cannot apply, all or nothing", async () => {
    // @ts-expect-error challenge
    const { applyPatch } = await import("./sso-scim-and-deprovisioning.js");
    const bad = (scimType: string) => ({ ok: false, status: 400, scimType });
    expect(applyPatch(user(), { Operations: [{ op: "replace", path: "active", value: false }] })).toEqual(bad("invalidSyntax"));
    expect(applyPatch(user(), body({ op: "move", path: "active", value: false }))).toEqual(bad("invalidSyntax"));
    expect(applyPatch(user(), body({ op: "replace", path: "emails", value: [] }))).toEqual(bad("invalidPath"));
    expect(applyPatch(user(), body({ op: "remove" }))).toEqual(bad("noTarget"));
    expect(applyPatch(user(), body({ op: "replace", path: "active", value: "maybe" }))).toEqual(bad("invalidValue"));
    const u = user();
    expect(applyPatch(u, body({ op: "replace", path: "displayName", value: "A" }, { op: "replace", path: "nope", value: 1 }))).toEqual(bad("invalidPath"));
    expect(u).toEqual(user());
  });

  it("property: member changes in either style match a set, and the input is never changed", async () => {
    // @ts-expect-error challenge
    const { applyPatch } = await import("./sso-scim-and-deprovisioning.js");
    const rng = mulberry32(120);
    for (let round = 0; round < 50; round++) {
      let g = { id: "g", displayName: "G", members: [] as { value: string }[] };
      const set = new Set<string>();
      for (let k = 0; k < 20; k++) {
        const id = `u${rng.int(0, 6)}`;
        const style = rng.int(0, 2);
        const op =
          style === 0 ? { op: "Add", path: "members", value: [{ value: id }] }
          : style === 1 ? { op: "Remove", path: "members", value: [{ value: id }] }
          : { op: "remove", path: `members[value eq "${id}"]` };
        if (style === 0) set.add(id);
        else set.delete(id);
        const before = JSON.stringify(g);
        const r = applyPatch(g, body(op));
        expect(JSON.stringify(g)).toBe(before);
        g = r.resource;
        expect(g.members.map((m: { value: string }) => m.value).sort()).toEqual([...set].sort());
      }
    }
  });
});

const REVOKED = "https://schemas.openid.net/secevent/caep/event-type/session-revoked";
const ISS = "https://idp.corp.example";
const set = (jti: string, iat: number, sub_id: object, event: object = { event_timestamp: iat }, type = REVOKED) => ({ jti, iat, sub_id, events: { [type]: event } });
const token = (sub: string, iat: number, exp = iat + 300, email?: string) => ({ iss: ISS, sub, iat, exp, email });

describe("Challenge 2: refuse tokens issued before a session-revoked event", () => {
  it("revokes by issuer and subject, or by email, and allows later tokens", async () => {
    // @ts-expect-error challenge
    const { createRevocationList } = await import("./sso-scim-and-deprovisioning.js");
    const list = createRevocationList({ maxTokenLife: 300 });
    expect(list.allows(token("ana", 1_000), 1_100)).toBe(true);
    expect(list.receive(set("j1", 1_050, { format: "iss_sub", iss: ISS, sub: "ana" }))).toBe("applied");
    expect(list.allows(token("ana", 1_000), 1_100)).toBe(false);
    expect(list.allows(token("ana", 1_050), 1_100)).toBe(false);
    expect(list.allows(token("ana", 1_051), 1_100)).toBe(true);
    expect(list.allows(token("bo", 1_000), 1_100)).toBe(true);
    expect(list.receive(set("j2", 1_060, { format: "email", email: "Bo@Corp.example" }))).toBe("applied");
    expect(list.allows(token("bo", 1_000, 1_300, "bo@corp.example"), 1_100)).toBe(false);
    expect(list.allows(token("ana", 1_051, 1_100), 1_100)).toBe(false);
  });

  it("ignores duplicates, older events, unknown events and unknown subject formats", async () => {
    // @ts-expect-error challenge
    const { createRevocationList } = await import("./sso-scim-and-deprovisioning.js");
    const list = createRevocationList({ maxTokenLife: 300 });
    const ana = { format: "iss_sub", iss: ISS, sub: "ana" };
    expect(list.receive(set("j1", 1_100, ana))).toBe("applied");
    expect(list.receive(set("j1", 1_100, ana))).toBe("duplicate");
    expect(list.receive(set("j2", 1_200, ana, { event_timestamp: 900 }))).toBe("applied");
    expect(list.allows(token("ana", 1_000), 1_150)).toBe(false);
    expect(list.receive(set("j3", 1_200, ana, {}, "https://schemas.openid.net/secevent/caep/event-type/credential-change"))).toBe("ignored");
    expect(list.receive(set("j4", 1_200, { format: "opaque", id: "x" }))).toBe("ignored");
    expect(list.receive(set("j5", 1_210, { ...ana, sub: "cy" }, {}))).toBe("applied");
    expect(list.allows(token("cy", 1_210), 1_215)).toBe(false);
    expect(list.size()).toBe(2);
  });

  it("forgets revocations once every token they could block has expired", async () => {
    // @ts-expect-error challenge
    const { createRevocationList } = await import("./sso-scim-and-deprovisioning.js");
    const list = createRevocationList({ maxTokenLife: 300 });
    list.receive(set("j1", 1_000, { format: "iss_sub", iss: ISS, sub: "ana" }));
    list.receive(set("j2", 1_200, { format: "iss_sub", iss: ISS, sub: "bo" }));
    expect(list.prune(1_299)).toBe(0);
    expect(list.prune(1_300)).toBe(1);
    expect(list.size()).toBe(1);
    expect(list.allows(token("bo", 1_150), 1_301)).toBe(false);
  });

  it("property: matches checking every event ever received", async () => {
    // @ts-expect-error challenge
    const { createRevocationList } = await import("./sso-scim-and-deprovisioning.js");
    const rng = mulberry32(1200);
    for (let round = 0; round < 30; round++) {
      const list = createRevocationList({ maxTokenLife: 60 });
      const seen: { sub: string; at: number }[] = [];
      let now = 0;
      for (let k = 0; k < 200; k++) {
        now += rng.int(0, 5);
        const sub = `s${rng.int(0, 4)}`;
        if (rng.next() < 0.3) {
          const at = now - rng.int(0, 20);
          list.receive(set(`j${k}`, now, { format: "iss_sub", iss: ISS, sub }, { event_timestamp: at }));
          seen.push({ sub, at });
        } else if (rng.next() < 0.1) {
          list.prune(now);
        } else {
          const iat = now - rng.int(0, 70);
          const t = token(sub, iat, iat + 60);
          const want = t.exp > now && !seen.some((e) => e.sub === sub && e.at >= iat);
          expect(list.allows(t, now)).toBe(want);
        }
      }
    }
  });
});
