import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { FRAMES, SCRIPTS, campaign, frames, visit, type FramePolicy, type LoadPolicy } from "./privacy-and-consent-architecture.js";

const VISITS = 10_000;
const choices = campaign(mulberry32(76), VISITS);
const optional = SCRIPTS.filter((s) => s.category !== "necessary").length;
const rejected = choices.filter((c) => !c.has("marketing")).length;

section(`MODEL: ${VISITS} first visits to a page with ${SCRIPTS.length} scripts (${optional} optional); 45% accept all, 35% reject, 10% accept analytics only, 10% ignore the banner`);
section("[1/2] Optional scripts that run without consent, by loading policy");
const policies: LoadPolicy[] = ["everything on page load", "only marketing waits for consent", "consent-gated loader, default deny"];
const load = policies.map((p) => {
  const runs = choices.map((c) => visit(c, p));
  return {
    p,
    before: runs[0]!.beforeChoice,
    cookies: runs[0]!.cookiesWithoutConsent,
    refused: runs.reduce((a, r) => a + r.refusedRan, 0),
    visitsWithRefused: runs.filter((r) => r.refusedRan > 0).length,
  };
});
table(
  ["loading policy", "optional scripts run before the choice", "cookies set before the choice", "refused scripts run (all visits)", "visits where a refused script ran"],
  load.map((l) => [l.p, `${l.before} of ${optional}`, l.cookies, l.refused, l.visitsWithRefused]),
);

section(`[2/2] Embedded frames from other origins (${FRAMES.filter((f) => f.category !== "necessary").length} optional of ${FRAMES.length}), for the ${rejected} visitors who refused marketing`);
const framePolicies: FramePolicy[] = ["consent cookie on the top page only", "consent sent to frames by postMessage", "click-to-load placeholder until consent"];
const fr = framePolicies.map((p) => {
  const runs = choices.filter((c) => !c.has("marketing")).map((c) => frames(c, p));
  return { p, informed: runs[0]!.informed, tracking: runs.reduce((a, r) => a + r.trackingWithoutConsent, 0) };
});
table(["how frames learn the choice", "optional frames that honour it", "frame loads tracking without consent"], fr.map((f) => [f.p, `${f.informed} of 4`, f.tracking]));

const [naive, partial, gated] = load;
result([
  `optional scripts that run before the visitor chooses: ${naive!.before} of ${optional} loading everything, ${partial!.before} when only marketing waits, ${gated!.before} with a default-deny loader; refused scripts run on ${naive!.visitsWithRefused}, ${partial!.visitsWithRefused} and ${gated!.visitsWithRefused} of ${VISITS} visits.`,
  `for ${rejected} visitors who refused marketing, embedded frames track without consent ${fr[0]!.tracking} times with a top-page cookie, ${fr[1]!.tracking} with postMessage, ${fr[2]!.tracking} behind click-to-load placeholders.`,
]);
