import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { CLOUD_COST, CLOUD_SECONDS, DOWNLOAD, LOCAL_SECONDS, MODEL_GB, PATHS, ROUTE, download, path, routeTasks, sessions, tasks } from "./models-in-the-browser.js";

section(`MODEL: a writing app with an AI feature; a cloud call takes ${CLOUD_SECONDS} s and costs $${CLOUD_COST}, an on-device answer ${LOCAL_SECONDS} s once the model is there; a WebGPU model is ${MODEL_GB} GB`);

section("[1/3] 10,000 sessions: 30% meet the built-in model's requirements (40% of those already have it), 70% have WebGPU, 25% use the feature");
const ss = sessions(mulberry32(112), 10_000);
const ps = PATHS.map((p) => ({ how: p.how, ...path(ss, p) }));
table(
  ["where the model runs", "people who can use the feature", "median seconds to the first answer", "cloud cost", "requests whose text left the device"],
  ps.map((p) => [p.how, `${(p.works * 100).toFixed(1)}%`, p.median.toFixed(1), `$${p.cost.toFixed(2)}`, `${(p.leftDevice * 100).toFixed(1)}%`]),
);

section("[2/3] When to download the WebGPU model, in the same sessions; 15% are on metered connections, and sessions last 1-60 minutes");
const ds = DOWNLOAD.map((d) => ({ how: d.how, ...download(ss, d) }));
table(
  ["when the model downloads", "GB downloaded by people who never used it, per 1,000 sessions", "GB over metered connections, per 1,000", "GB lost to cut-off downloads, per 1,000", "median seconds to the first answer"],
  ds.map((d) => [d.how, d.unusedGb.toFixed(1), d.meteredGb.toFixed(1), d.redoneGb.toFixed(1), d.medianWait.toFixed(1)]),
);

section("[3/3] 1,000 requests: 40% summaries, 20% translations, 15% labels, 25% reasoning; the small model passes 45-92% depending on the task, the cloud model 90-97%");
const ts = tasks(mulberry32(1120), 1_000);
const rs = ROUTE.map((r) => ({ how: r.how, ...routeTasks(mulberry32(1121), ts, r) }));
table(
  ["which requests run on the device", "answers that pass the evaluation", "cloud calls per 1,000", "median seconds"],
  rs.map((r) => [r.how, `${(r.pass * 100).toFixed(1)}%`, r.cloudPer1000.toFixed(0), r.median.toFixed(1)]),
);

result([
  `the built-in model alone reached ${(ps[1]!.works * 100).toFixed(1)}% of people and a WebGPU model ${(ps[2]!.works * 100).toFixed(1)}%, with a median ${ps[2]!.median.toFixed(1)} s first answer; using the built-in model where it exists and the cloud elsewhere reached ${(ps[3]!.works * 100).toFixed(1)}% at ${ps[3]!.median.toFixed(1)} s, cutting cloud cost from $${ps[0]!.cost.toFixed(2)} to $${ps[3]!.cost.toFixed(2)}`,
  `downloading on page load spent ${ds[0]!.unusedGb.toFixed(1)} GB per 1,000 sessions on people who never used the feature and ${ds[0]!.meteredGb.toFixed(1)} GB on metered connections; downloading on first use with the cloud answering meanwhile spent none on non-users and answered in ${ds[2]!.medianWait.toFixed(1)} s, and resuming on unmetered connections lost ${ds[3]!.redoneGb.toFixed(1)} GB`,
  `the small model for everything passed ${(rs[0]!.pass * 100).toFixed(1)}% and the cloud ${(rs[1]!.pass * 100).toFixed(1)}%; routing reasoning to the cloud passed ${(rs[2]!.pass * 100).toFixed(1)}% with ${rs[2]!.cloudPer1000.toFixed(0)} cloud calls, and also sending failed local checks there passed ${(rs[3]!.pass * 100).toFixed(1)}% with ${rs[3]!.cloudPer1000.toFixed(0)}`,
]);
