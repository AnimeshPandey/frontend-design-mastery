import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { HOUR, longestRemaining, openSessions, simulateDeploy, STRATEGIES } from "./deployment-skew-and-versioning.js";

const SESSIONS = 10_000;
const sessions = openSessions(mulberry32(42), SESSIONS);
const rows = STRATEGIES.map((s) => ({ s, r: simulateDeploy(sessions, s) }));
const window = Math.ceil(longestRemaining(sessions) / HOUR) * HOUR;
const covered = simulateDeploy(sessions, { name: "window", oldAssetsKeptMs: window, oldApiKeptMs: window, pollEveryMs: null });

section(`MODEL: a deploy at t = 0 with ${SESSIONS.toLocaleString("en-US")} sessions open, up to 8 h long, navigating every 1-10 min`);
section("[1/3] Navigations after the deploy that fail");
table(
  ["strategy", "failed", "of navigations", "sessions hit"],
  rows.map(({ s, r }) => [s.name, r.failed, `${r.failedPct.toFixed(1)}% of ${r.navigations}`, r.sessionsHit]),
);
section("[2/3] A compatibility window as long as the longest session");
section(`  Longest session still open ends ${(longestRemaining(sessions) / HOUR).toFixed(1)} h after deploy; keeping ${window / HOUR} h fails ${covered.failed} navigations.`);
section("[3/3] What the numbers mean");
section("  Old tabs keep running old code. Keep what they need until they reload, and tell them to reload at a safe moment.");
const [del, keep, poll] = rows.map((x) => x.r);
result([
  `delete + break: ${del!.failedPct.toFixed(1)}% of post-deploy navigations fail; keep 1 h: ${keep!.failedPct.toFixed(1)}%; keep 1 h + poll: ${poll!.failed}.`,
  `compatibility window ≥ longest session (${window / HOUR} h): ${covered.failed} failures.`,
]);
