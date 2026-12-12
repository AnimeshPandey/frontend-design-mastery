import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { IDENTIFY, LEEWAY, LIMIT, OPERATORS, WINDOW, events, hour, identify, limit, replays, skews, traffic, validity } from "./recognizing-agent-traffic.js";

section(`MODEL: a retailer's site and API; ${OPERATORS} agent operators each rotate a signing key and add an IP prefix once in the month`);

section("[1/3] 100,000 requests over 30 days: 70% people, 16% declared agents (a quarter running in the user's browser), 14% bots (60% claim to be an agent)");
const rs = traffic(mulberry32(115), 100_000);
const ev = events(mulberry32(1151));
const id = IDENTIFY.map((p) => ({ how: p.how, ...identify(rs, ev, p) }));
table(
  ["how the site decides a request is a known agent", "bots treated as a known agent", "agent requests not recognized"],
  id.map((r) => [r.how, `${r.botsAsAgents.toLocaleString("en-US")} of ${r.bots.toLocaleString("en-US")}`, `${r.agentsMissed.toLocaleString("en-US")} of ${r.agents.toLocaleString("en-US")}`]),
);

section("[2/3] one hour: an agent sends 6,000 requests for 600 users from 8 IPs, one user's runaway task adds 4,000, a scraper sends 20,000 with the agent's User-Agent from 2,000 IPs");
const hs = hour(mulberry32(1152));
const li = LIMIT.map((l) => ({ how: l.how, ...limit(hs, l) }));
table(
  ["what the rate limit is keyed on", "agent's normal requests refused", "runaway task requests served", "scraper requests served"],
  li.map((r) => [r.how, r.agentRejected.toLocaleString("en-US"), r.runawayServed.toLocaleString("en-US"), r.scraperServed.toLocaleString("en-US")]),
);

section(`[3/3] 10,000 signed requests an hour; 2% are captured from a shared log, half replayed within 10 minutes and half within 48 h; ${LEEWAY} s of leeway for clocks running ahead`);
const sk = skews(mulberry32(1153), 10_000);
const rp = replays(mulberry32(1154), 10_000);
const va = WINDOW.map((w) => ({ how: w.how, ...validity(sk, rp, w, 10_000) }));
table(
  ["how long a signature stays valid", "replays accepted", "real requests refused for clock skew", "nonces the verifier keeps"],
  va.map((r) => [r.how, `${r.replayed} of ${r.captured}`, r.rejected, r.nonces.toLocaleString("en-US")]),
);

result([
  `trusting the User-Agent string treated ${id[0]!.botsAsAgents.toLocaleString("en-US")} bot requests as agents; published IP ranges cut that to ${id[1]!.botsAsAgents.toLocaleString("en-US")} (bots on a hosted browser service) but missed ${id[1]!.agentsMissed.toLocaleString("en-US")} agent requests; signatures let no bot through, and re-fetching the key directory on an unknown keyid missed ${id[3]!.agentsMissed} instead of ${id[2]!.agentsMissed.toLocaleString("en-US")} after key rotations`,
  `limiting per IP refused ${li[0]!.agentRejected.toLocaleString("en-US")} of the agent's normal requests and served all ${li[0]!.scraperServed.toLocaleString("en-US")} scraper requests; per User-Agent string the scraper took ${li[1]!.scraperServed.toLocaleString("en-US")} of the agent's quota; per verified agent no scraper request got in, and adding a limit per end user cut the runaway task to ${li[3]!.runawayServed} so ${li[3]!.agentRejected} normal requests were refused instead of ${li[2]!.agentRejected.toLocaleString("en-US")}`,
  `a 24 h signature let ${va[0]!.replayed} of ${va[0]!.captured} replays in; 5 minutes let ${va[1]!.replayed} in and remembering nonces stopped all of them for ${va[2]!.nonces.toLocaleString("en-US")} stored nonces; 30 s refused ${va[3]!.rejected} real requests for clock skew instead of ${va[2]!.rejected}`,
]);
