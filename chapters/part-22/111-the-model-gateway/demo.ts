import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { FALLBACK, LIMIT, PROVIDER_TPS, PROXY_BUFFER, STREAM, TENANTS, TOKENS_PER_SECOND, fallback, limit, requests, stream, streams, traffic } from "./the-model-gateway.js";

section(`MODEL: a gateway between an app's ${TENANTS} tenants and its model providers; the provider allows ${PROVIDER_TPS.toLocaleString("en-US")} tokens a second, refilled continuously`);

section("[1/3] 10 minutes of traffic; from minute 3 to minute 6 one tenant sends three 80,000-token requests a second");
const calls = traffic(mulberry32(111));
const ls = LIMIT.map((l) => ({ how: l.how, ...limit(calls, l) }));
table(
  ["how the gateway limits tenants", "other tenants' requests refused", "the busy tenant's requests refused", "429s from the provider"],
  ls.map((l) => [l.how, `${l.normalRejected} of ${l.normal}`, `${l.noisyRejected} of ${l.noisy}`, l.provider429]),
);

section("[2/3] 10,000 requests over a day; the primary provider has three incidents of 10-40 minutes where it fails 80% of calls");
const rs = requests(mulberry32(1110), 10_000);
const fs = FALLBACK.map((f) => ({ how: f.how, ...fallback(mulberry32(1111), rs, f) }));
table(
  ["what the gateway does on a failure", "requests failed", "calls wasted on a failing provider", "answers from the second provider", "p95 seconds"],
  fs.map((f) => [f.how, f.failed, f.wasted.toLocaleString("en-US"), f.second, f.p95]),
);

section(`[3/3] 1,000 streamed answers of 200-1,500 tokens at ${TOKENS_PER_SECOND} tokens a second; people who see nothing for 5 s may leave`);
const ss = streams(mulberry32(1112), 1_000);
const st = STREAM.map((m) => ({ how: m.how, ...stream(ss, m) }));
table(
  ["how the gateway streams", "median seconds to first token", "p95 seconds to first token", "people who left before seeing anything, per 1,000", "tokens generated after the person left, per answer"],
  st.map((s) => [s.how, s.median.toFixed(2), s.p95.toFixed(2), s.leftBlankPer1000.toFixed(0), s.afterPerRequest.toFixed(1)]),
);

result([
  `without a per-tenant limit ${ls[0]!.normalRejected} of ${ls[0]!.normal} requests from other tenants were refused while one tenant flooded the provider; 60 requests a minute still refused ${ls[2]!.normalRejected}, because one request can be 80,000 tokens; a token bucket per tenant refused ${ls[3]!.normalRejected}`,
  `returning the primary's errors failed ${fs[0]!.failed} requests; retrying failed ${fs[1]!.failed} and wasted ${fs[1]!.wasted.toLocaleString("en-US")} calls; falling back failed ${fs[2]!.failed}, and skipping the primary while it failed cut wasted calls from ${fs[2]!.wasted} to ${fs[3]!.wasted}`,
  `waiting for the whole answer showed the first token after ${st[0]!.median.toFixed(2)} s, and a proxy buffering ${PROXY_BUFFER / 1_024} KB after ${st[1]!.median.toFixed(2)} s; flushing each event showed it after ${st[2]!.median.toFixed(2)} s, and cancelling the model call when people left cut tokens nobody read from ${st[2]!.afterPerRequest.toFixed(1)} to ${st[3]!.afterPerRequest.toFixed(1)} an answer`,
]);
