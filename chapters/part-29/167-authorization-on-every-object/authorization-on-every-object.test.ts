import { describe, expect, it } from "vitest";
import { can, createApi, createNaiveApi, type Actor, type Doc, type Role } from "./authorization-on-every-object.js";

const actor = (orgId: string, role: Role, userId = `${orgId}-${role}`): Actor => ({ userId, orgId, role });

const seed = (): Map<string, Doc> =>
  new Map(
    [
      { id: "a1", orgId: "north", ownerId: "north-editor", title: "plan", status: "draft" as const },
      { id: "a2", orgId: "north", ownerId: "north-admin", title: "news", status: "published" as const },
      { id: "b1", orgId: "south", ownerId: "south-editor", title: "wages", status: "draft" as const },
    ].map((doc) => [doc.id, doc]),
  );

describe("the policy", () => {
  it("refuses another organisation, even for an admin", () => {
    expect(can(actor("north", "admin"), "read", seed().get("b1")!)).toBe(false);
  });

  it("lets an editor change only what they own", () => {
    const editor = actor("north", "editor");
    expect(can(editor, "update", seed().get("a1")!)).toBe(true);
    expect(can(editor, "update", seed().get("a2")!)).toBe(false);
  });

  it("refuses an action or a role it has no rule for", () => {
    const doc = seed().get("a2")!;
    expect(can(actor("north", "admin"), "export" as never, doc)).toBe(false);
    expect(can(actor("north", "suspended" as never), "read", doc)).toBe(false);
  });

  it("hides another person's draft from a viewer", () => {
    expect(can(actor("north", "viewer"), "read", seed().get("a1")!)).toBe(false);
  });
});

describe("the naive API", () => {
  it("returns another organisation's document to anyone who has the id", () => {
    expect(createNaiveApi(seed()).get(actor("north", "viewer"), "b1").status).toBe(200);
  });

  it("lets a request body move a document", () => {
    const docs = seed();
    createNaiveApi(docs).update(actor("north", "editor"), "a1", { orgId: "south" });
    expect(docs.get("a1")!.orgId).toBe("south");
  });

  it("checks only the first id of a bulk delete", () => {
    const docs = seed();
    createNaiveApi(docs).remove(actor("north", "admin"), ["a1", "b1"]);
    expect(docs.has("b1")).toBe(false);
  });
});

describe("the checked API", () => {
  it("answers 404 for a hidden document and for a missing one", () => {
    const api = createApi(seed());
    expect(api.get(actor("north", "viewer"), "b1")).toEqual({ status: 404 });
    expect(api.get(actor("north", "viewer"), "zz")).toEqual({ status: 404 });
  });

  it("answers 403 when the caller may see it and may not change it", () => {
    expect(createApi(seed()).update(actor("north", "viewer"), "a2", { title: "x" })).toEqual({ status: 403 });
  });

  it("ignores fields that a caller may not send", () => {
    const docs = seed();
    createApi(docs).update(actor("north", "editor"), "a1", { title: "new", orgId: "south", ownerId: "south-editor" });
    expect(docs.get("a1")).toMatchObject({ title: "new", orgId: "north", ownerId: "north-editor" });
  });

  it("saves nothing when a value is the wrong kind", () => {
    const docs = seed();
    const api = createApi(docs);
    const editor = actor("north", "editor");
    for (const patch of [{ status: "banana" }, { title: { x: 1 } }, { title: "fine", status: null }, null]) {
      expect(api.update(editor, "a1", patch as never)).toEqual({ status: 400 });
    }
    expect(docs.get("a1")).toMatchObject({ title: "plan", status: "draft" });
  });

  it("does not let a caller change a stored document through the list", () => {
    const docs = seed();
    const listed = createApi(docs).list(actor("north", "viewer"));
    if (listed.status === 200) listed.body[0]!.orgId = "south";
    expect(docs.get("a2")!.orgId).toBe("north");
  });

  it("deletes nothing when one id in the batch is refused", () => {
    const docs = seed();
    expect(createApi(docs).remove(actor("north", "admin"), ["a1", "b1"])).toEqual({ status: 404 });
    expect(docs.size).toBe(3);
  });
});

describe("property: no call reads or changes another organisation", () => {
  it("holds for every actor, id and route", () => {
    const actors = ["north", "south"].flatMap((org) => (["viewer", "editor", "admin"] as const).map((r) => actor(org, r)));
    for (const caller of actors) {
      for (const id of seed().keys()) {
        const docs = seed();
        const api = createApi(docs);
        const answers = [
          api.get(caller, id),
          api.update(caller, id, { title: "t", orgId: caller.orgId }),
          api.remove(caller, [id]),
        ];
        for (const answer of answers) {
          if (answer.status === 200 && !Array.isArray(answer.body)) expect(answer.body.orgId).toBe(caller.orgId);
        }
        for (const [key, was] of seed()) {
          if (was.orgId !== caller.orgId) expect(docs.get(key)).toEqual(was);
        }
        for (const doc of api.list(caller).status === 200 ? (api.list(caller) as { body: Doc[] }).body : []) {
          expect(doc.orgId).toBe(caller.orgId);
        }
      }
    }
  });
});
