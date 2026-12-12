import type { Rng } from "../../../lib/rng.js";

export type App = {
  malicious: boolean;
  leaksBy: "fetch" | "navigation";
  runaway: boolean;
  frozenFor: number;
  isolatingBrowser: boolean;
  wantsWrite: boolean;
  approves: boolean;
};

// 2% malicious (planted by an injected document), 4% never finish, 30% want to save something.
export function apps(rng: Rng, n: number): App[] {
  return Array.from({ length: n }, () => ({
    malicious: rng.next() < 0.02,
    leaksBy: rng.next() < 0.9 ? "fetch" : "navigation",
    runaway: rng.next() < 0.04,
    frozenFor: 10 + rng.next() * 20,
    isolatingBrowser: rng.next() < 0.85,
    wantsWrite: rng.next() < 0.3,
    approves: rng.next() < 0.15,
  }));
}

export const WHERE = [
  { how: "inline in the app's page", reachesApp: true, csp: false },
  { how: "iframe on the app's origin, sandbox allow-scripts allow-same-origin", reachesApp: true, csp: false },
  { how: "sandboxed iframe, scripts only, same site as the app", reachesApp: false, csp: false },
  { how: "sandboxed iframe on a separate site, CSP default-src 'none'", reachesApp: false, csp: true },
] as const;
export type Where = (typeof WHERE)[number];

// Every malicious app tries all four attacks; CSP does not stop a frame navigating itself.
export function where(as: App[], w: Where) {
  const bad = as.filter((a) => a.malicious);
  const reached = w.reachesApp ? bad.length : 0;
  return {
    malicious: bad.length,
    session: reached,
    credentialed: reached,
    sentOut: bad.filter((a) => !w.csp || a.leaksBy === "navigation").length,
    topNavigated: reached,
  };
}

export const RUN = [
  { how: "on the app's main thread", ownThread: "never", watchdog: false },
  { how: "in a sandboxed iframe on the same site", ownThread: "never", watchdog: false },
  { how: "in a frame on a separate site, removed when its heartbeat stops", ownThread: "isolating", watchdog: true },
  { how: "in a worker inside that frame, terminated after 2 s", ownThread: "always", watchdog: true },
] as const;
export type Run = (typeof RUN)[number];
export const WATCHDOG = 2;

export function run(as: App[], r: Run) {
  let runaway = 0;
  let frozen = 0;
  let reloads = 0;
  let stopped = 0;
  for (const a of as) {
    if (!a.runaway) continue;
    runaway++;
    const own = r.ownThread === "always" || (r.ownThread === "isolating" && a.isolatingBrowser);
    if (own && r.watchdog) {
      stopped++;
      continue;
    }
    frozen += a.frozenFor;
    reloads++;
  }
  return { runaway, frozen, reloads, stopped };
}

export const ACCESS = [
  { how: "the user's session token, full access", records: 5_000, writes: "any" },
  { how: "a read-only token for the app's dataset", records: 400, writes: "none" },
  { how: "no token; the host posts in the rows the user picked", records: 40, writes: "none" },
  { how: "the same, plus saves through the host after the user confirms", records: 40, writes: "confirm" },
] as const;
export type Access = (typeof ACCESS)[number];

// Run in the best sandbox above, so only a self-navigation gets data out.
export function access(as: App[], x: Access) {
  let exposed = 0;
  let unwanted = 0;
  let blocked = 0;
  let prompts = 0;
  for (const a of as) {
    if (a.malicious) {
      if (a.leaksBy === "navigation") exposed += x.records;
      if (x.writes === "any") unwanted++;
      if (x.writes === "confirm") {
        prompts++;
        if (a.approves) unwanted++;
      }
    } else if (a.wantsWrite) {
      if (x.writes === "none") blocked++;
      if (x.writes === "confirm") prompts++;
    }
  }
  return { exposed, unwanted, blocked, prompts: prompts / as.length };
}
