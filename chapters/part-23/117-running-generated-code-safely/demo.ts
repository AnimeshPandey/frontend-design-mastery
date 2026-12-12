import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { ACCESS, RUN, WATCHDOG, WHERE, access, apps, run, where } from "./running-generated-code-safely.js";

section("MODEL: an analytics product where the assistant writes small apps (charts, calculators, forms) and runs them for the user");

const as = apps(mulberry32(117), 10_000);

section("[1/3] 10,000 generated apps; 2% were steered by an injected document to steal the session, call the API, send data out and navigate the page");
const wh = WHERE.map((w) => ({ how: w.how, ...where(as, w) }));
table(
  ["where the generated code runs", "read the session", "called the API as the user", "sent data out", "navigated the app's page"],
  wh.map((r) => [r.how, `${r.session} of ${r.malicious}`, r.credentialed, r.sentOut, r.topNavigated]),
);

section(`[2/3] the same apps; 4% loop forever; 85% of users are on a browser that runs cross-site frames in their own process`);
const ru = RUN.map((r) => ({ how: r.how, ...run(as, r) }));
table(
  ["how the code is run", "seconds the app was frozen", "page reloads by the user", `runaway apps stopped within ${WATCHDOG} s`],
  ru.map((r) => [r.how, Math.round(r.frozen).toLocaleString("en-US"), r.reloads, `${r.stopped} of ${r.runaway}`]),
);

section("[3/3] the apps need the user's data; 30% of the honest ones want to save something; people approve 15% of a malicious app's save requests");
const ac = ACCESS.map((x) => ({ how: x.how, ...access(as, x) }));
table(
  ["what the generated app is given", "records sent out by malicious apps", "unwanted writes", "honest saves that could not happen", "prompts per app"],
  ac.map((r) => [r.how, r.exposed.toLocaleString("en-US"), r.unwanted, r.blocked.toLocaleString("en-US"), r.prompts.toFixed(3)]),
);

result([
  `inline code and a frame with allow-scripts and allow-same-origin both let all ${wh[0]!.malicious} malicious apps read the session, call the API and navigate the page; a scripts-only sandbox stopped those three but ${wh[2]!.sentOut} still sent data out; a separate site with CSP left ${wh[3]!.sentOut}, all by navigating the frame itself`,
  `running on the main thread froze the app for ${Math.round(ru[0]!.frozen).toLocaleString("en-US")} s and the same-site frame did no better; a separate-site frame with a heartbeat stopped ${ru[2]!.stopped} of ${ru[2]!.runaway}, and a worker with a ${WATCHDOG} s limit stopped all of them with no freeze`,
  `a full-access token sent ${ac[0]!.exposed.toLocaleString("en-US")} records out and allowed ${ac[0]!.unwanted} unwanted writes; posting in only the rows the user picked sent ${ac[2]!.exposed.toLocaleString("en-US")} out but blocked ${ac[2]!.blocked.toLocaleString("en-US")} honest saves; confirmed saves through the host allowed ${ac[3]!.unwanted} unwanted writes for ${ac[3]!.prompts.toFixed(3)} prompts per app`,
]);
