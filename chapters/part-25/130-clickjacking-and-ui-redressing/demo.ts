import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { EMBED, FRAMING, GESTURE, attacks, embed, embedClicks, framing, gesture, people } from "./clickjacking-and-ui-redressing.js";

section("MODEL: an OAuth consent page and a delete-workspace button, plus a subscribe button that other sites embed");

section("[1/3] 10,000 attempts to make a signed-in person click Authorize without seeing it");
const as = attacks(mulberry32(130), 10_000);
const fr = FRAMING.map((f) => ({ how: f.how, ...framing(as, f) }));
table(
  ["defense on the consent page", "authorizations hijacked", "by framed overlays", "by sandboxed frames", "by double-click swaps"],
  fr.map((r) => [r.how, String(r.hijacked), String(r.byKind["scripted frame"]), String(r.byKind["sandboxed frame"]), String(r.byKind["double-click swap"])]),
);

section("[2/3] 100,000 clicks a day on an embedded subscribe button");
const cs = embedClicks(mulberry32(1301), 100_000);
const em = EMBED.map((e) => ({ how: e.how, ...embed(cs, e) }));
table(
  ["how the widget checks a click", "subscriptions hijacked", "legitimate subscriptions lost", "popups shown"],
  em.map((r) => [r.how, String(r.hijacked), String(r.lost), String(r.popups)]),
);

section("[3/3] 10,000 people a day on the consent page, and the double-click swaps that survive frame-ancestors");
const ps = people(mulberry32(1302), 10_000);
const swaps = fr[3]!.byKind["double-click swap"];
const ge = GESTURE.map((g) => ({ how: g.how, ...gesture(ps, swaps, g) }));
table(
  ["gesture check", "authorizations hijacked", "people locked out", "people asked for an extra step"],
  ge.map((r) => [r.how, String(r.hijacked), String(r.lockedOut), String(r.extraSteps)]),
);

result([
  `with no defense ${fr[0]!.hijacked} of 10,000 attempts got an authorization; a frame-busting script left ${fr[1]!.hijacked} because sandboxed frames never run it; SameSite=Lax and frame-ancestors each left ${fr[3]!.hijacked}, all double-click swaps in a top-level window; adding a gesture check left ${fr[4]!.hijacked}`,
  `accepting every embedded click let ${em[0]!.hijacked} subscriptions a day be hijacked; a popup for every action stopped them and lost ${em[1]!.lost}; IntersectionObserver v2 with a popup fallback stopped them and lost ${em[3]!.lost}, while accepting clicks where it is unsupported let ${em[2]!.hijacked} through`,
  `disabling buttons until a mouse move or Tab stopped all ${swaps} swaps and locked out ${ge[1]!.lockedOut} screen reader and voice control users; asking for a second click instead locked out none and added a step for ${ge[2]!.extraSteps}; re-authenticating every consent added a step for all ${ge[3]!.extraSteps}`,
]);
