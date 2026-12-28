import { createHash } from "node:crypto";

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

// The same value always gives the same text, whatever order its keys arrived in.
export function canonical(value: Json): string {
  if (typeof value === "number" && !Number.isFinite(value)) throw new RangeError("not a JSON number");
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const fields = Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key]!)}`);
    return `{${fields.join(",")}}`;
  }
  return JSON.stringify(value);
}

// What the person is shown: the tool, its arguments and the record as it stood.
export type Action = { tool: string; args: Json; target: string; version: number };
export const digestOf = (action: Action) => createHash("sha256").update(canonical(action)).digest("hex");

export type World = {
  now: () => number;
  version: (target: string) => number;
  mayApprove: (user: string, action: Action) => boolean;
  // Must apply a given key at most once and return the same result for it again.
  execute: (action: Action, key: string) => string;
  // What the target did with this key, or undefined if it never applied it.
  lookup: (key: string) => string | undefined;
};

export type Outcome = { ok: true; result: string } | { ok: false; reason: string };
export type Request = { id: string; requester: string; action: Action; digest: string; expiresAt: number };
export type Approvals = {
  propose(requester: string, action: Action): Request;
  approve(id: string, approver: string, seenDigest: string): Outcome;
  run(id: string, action: Action): Outcome;
};

const no = (reason: string): Outcome => ({ ok: false, reason });

// The common first version: a flag that says somebody clicked yes.
export function flagApprovals(world: World): Approvals {
  const approved = new Set<string>();
  let count = 0;
  let attempt = 0;
  return {
    propose(requester, action) {
      return { id: `ap-${++count}`, requester, action, digest: digestOf(action), expiresAt: Infinity };
    },
    approve(id) {
      approved.add(id);
      return { ok: true, result: "approved" };
    },
    run(id, action) {
      if (!approved.has(id)) return no("not approved");
      return { ok: true, result: world.execute(action, `${id}-${++attempt}`) };
    },
  };
}

type Stored = Request & { state: "pending" | "approved" | "running" | "done"; approver?: string; result?: string };

// An approval of one exact action, by someone allowed, for a limited time, used once.
export function boundApprovals(world: World, ttl: number): Approvals {
  const requests = new Map<string, Stored>();
  let count = 0;
  return {
    propose(requester, action) {
      // The server reads the version itself. A value from the proposer is ignored.
      const copy = { ...structuredClone(action), version: world.version(action.target) };
      const request: Stored = { id: `ap-${++count}`, requester, action: copy, digest: digestOf(copy), expiresAt: world.now() + ttl, state: "pending" };
      requests.set(request.id, request);
      return structuredClone(request);
    },

    approve(id, approver, seenDigest) {
      const request = requests.get(id);
      if (!request || request.state !== "pending") return no("not pending");
      if (world.now() >= request.expiresAt) return no("expired");
      if (approver === request.requester) return no("own request");
      if (!world.mayApprove(approver, request.action)) return no("not allowed to approve");
      if (seenDigest !== request.digest) return no("reviewed something else");
      request.state = "approved";
      request.approver = approver;
      return { ok: true, result: "approved" };
    },

    run(id, action) {
      const request = requests.get(id);
      if (!request) return no("unknown request");
      if (request.state === "pending") return no("not approved");
      if (digestOf(action) !== request.digest) return no("changed after approval");
      if (request.state === "done") return { ok: true, result: request.result! };
      // A run that started and never reported back may or may not have happened,
      // so ask the target. If it did not, every check applies again.
      let result = request.state === "running" ? world.lookup(request.id) : undefined;
      if (result === undefined) {
        if (world.now() >= request.expiresAt) return no("expired");
        if (!world.mayApprove(request.approver!, request.action)) return no("approver lost the right");
        if (world.version(request.action.target) !== request.action.version) return no("record changed since review");
        request.state = "running";
        result = world.execute(request.action, request.id);
      }
      request.result = result;
      request.state = "done";
      return { ok: true, result };
    },
  };
}

// A pretend payment system. It applies each key once. It can lose a reply after
// paying, or drop a call before it pays.
export function createShop(options: { loseFirstReply?: boolean; dropFirstCall?: boolean } = {}) {
  const state = { time: 0, version: 3, approvers: new Set(["mira", "sam"]), paid: [] as number[] };
  const applied = new Map<string, string>();
  let lose = options.loseFirstReply ?? false;
  let drop = options.dropFirstCall ?? false;
  const world: World = {
    now: () => state.time,
    version: () => state.version,
    mayApprove: (user) => state.approvers.has(user),
    lookup: (key) => applied.get(key),
    execute(action, key) {
      if (drop) {
        drop = false;
        throw new Error("the call never arrived");
      }
      if (!applied.has(key)) {
        const { amount } = action.args as { amount: number };
        state.paid.push(amount);
        state.version++;
        applied.set(key, `refunded ${amount}`);
      }
      if (lose) {
        lose = false;
        throw new Error("the reply was lost");
      }
      return applied.get(key)!;
    },
  };
  return { world, state };
}

// Reference solutions for the challenges.
export function changedFields(before: Json, after: Json, path = ""): string[] {
  const isGroup = (value: Json): value is Json[] | { [key: string]: Json } => typeof value === "object" && value !== null;
  if (isGroup(before) && isGroup(after) && Array.isArray(before) === Array.isArray(after)) {
    const old = before as Record<string, Json>;
    const now = after as Record<string, Json>;
    return [...new Set([...Object.keys(old), ...Object.keys(now)])].sort().flatMap((key) => {
      const next = path ? `${path}.${key}` : key;
      return Object.hasOwn(old, key) && Object.hasOwn(now, key) ? changedFields(old[key]!, now[key]!, next) : [next];
    });
  }
  return canonical(before) === canonical(after) ? [] : [path];
}

export function enoughApprovals(requester: string, digest: string, approvals: { approver: string; digest: string }[], needed: number) {
  const people = approvals.filter((a) => a.digest === digest && a.approver !== requester).map((a) => a.approver);
  return new Set(people).size >= needed;
}
