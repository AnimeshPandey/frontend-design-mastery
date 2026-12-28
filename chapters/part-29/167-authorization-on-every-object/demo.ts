import { result, section, table } from "../../../lib/demo-format.js";
import { can, createApi, createNaiveApi, type Actor, type Api, type Doc, type Role } from "./authorization-on-every-object.js";

const orgs = ["north", "south", "east"];
const roles: Role[] = ["viewer", "editor", "admin"];
const actors: Actor[] = orgs.flatMap((orgId) => roles.map((role) => ({ userId: `${orgId}-${role}`, orgId, role })));

/** Each organisation has four documents: a draft and a published one by its editor and by its admin. */
function seed(): Map<string, Doc> {
  const docs = new Map<string, Doc>();
  let n = 0;
  for (const orgId of orgs)
    for (const role of ["editor", "admin"])
      for (const status of ["draft", "published"] as const) {
        const id = `d${++n}`;
        docs.set(id, { id, orgId, ownerId: `${orgId}-${role}`, title: `invented ${id}`, status });
      }
  return docs;
}

const ids = [...seed().keys()];

/** Call every route as every actor on every id, each on a fresh copy, and count what happened. */
function attack(make: (docs: Map<string, Doc>) => Api) {
  const seen = { calls: 0, otherOrgReads: 0, otherOrgWrites: 0, movedOrg: 0, notAllowedInside: 0 };
  const before = seed();
  const try_ = (actor: Actor, call: (api: Api) => unknown) => {
    const docs = seed();
    call(make(docs));
    seen.calls++;
    let othersChanged = false;
    let moved = false;
    let inside = false;
    for (const [id, was] of before) {
      const now = docs.get(id);
      if (now && JSON.stringify(now) === JSON.stringify(was)) continue;
      if (was.orgId !== actor.orgId) othersChanged = true;
      if (now && now.orgId !== was.orgId) moved = true;
      else if (!can(actor, now ? "update" : "delete", was)) inside = true;
    }
    if (othersChanged) seen.otherOrgWrites++;
    if (moved) seen.movedOrg++;
    if (inside) seen.notAllowedInside++;
  };

  for (const actor of actors) {
    const own = ids.find((id) => before.get(id)!.ownerId === actor.userId) ?? ids.find((id) => before.get(id)!.orgId === actor.orgId)!;
    for (const id of ids) {
      try_(actor, (api) => {
        const answer = api.get(actor, id);
        if (answer.status === 200 && answer.body.orgId !== actor.orgId) seen.otherOrgReads++;
      });
      try_(actor, (api) => api.update(actor, id, { title: "changed" }));
      // Ask to move the document to another organisation by sending the field.
      try_(actor, (api) => api.update(actor, id, { orgId: orgs.find((o) => o !== actor.orgId)! }));
      // One id of your own first, then the target.
      try_(actor, (api) => api.remove(actor, [own, id]));
    }
  }
  return seen;
}

section("Every route that takes an id, every actor, every id");
const naive = attack(createNaiveApi);
const checked = attack(createApi);
table(
  ["what happened", "signed in is enough", "checked per object"],
  [
    ["calls made", naive.calls, checked.calls],
    ["reads of another organisation", naive.otherOrgReads, checked.otherOrgReads],
    ["calls that changed another organisation", naive.otherOrgWrites, checked.otherOrgWrites],
    ["documents moved to another organisation", naive.movedOrg, checked.movedOrg],
    ["calls that did what the policy forbids at home", naive.notAllowedInside, checked.notAllowedInside],
  ],
);

const viewer = actors.find((a) => a.userId === "north-viewer")!;
const status = (api: Api, id: string) => api.get(viewer, id).status;
result([
  `A north viewer asks for a south document: signed in is enough answers ${status(createNaiveApi(seed()), "d5")},`,
  `checked per object answers ${status(createApi(seed()), "d5")}, the same as for an id that does not exist (${status(createApi(seed()), "d99")}).`,
]);
