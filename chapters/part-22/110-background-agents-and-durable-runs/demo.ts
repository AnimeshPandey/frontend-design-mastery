import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { CRASH_EVERY, DEPLOY, DEPLOY_AT, NOTIFY_SPEEDUP, RECOVER, WAIT, agentRuns, approvals, deploy, inFlight, recover, wait } from "./background-agents-and-durable-runs.js";

section(`MODEL: background agent runs of 10-80 steps of 2-30 s, 15% of them side effects; a worker crashes or is redeployed every ${CRASH_EVERY / 60} minutes on average`);

section("[1/3] 1,000 runs, four ways to survive a crash");
const rs = agentRuns(mulberry32(110), 1_000);
const rc = RECOVER.map((r) => ({ how: r.how, ...recover(mulberry32(1100), rs, r) }));
table(
  ["what happens after a crash", "runs finished", "minutes of work redone, per 1,000 runs", "side effects done twice, per 1,000 runs", "runs left half done, per 1,000"],
  rc.map((r) => [r.how, `${(r.finished * 100).toFixed(1)}%`, Math.round(r.redonePer1000).toLocaleString("en-US"), r.twicePer1000.toFixed(0), r.halfDonePer1000.toFixed(0)]),
);

section(`[2/3] 30% of 1,000 runs stop for a person's approval: half answer within 10 minutes, 30% within 8 hours, the rest in 1-3 days; a notification makes them answer ${NOTIFY_SPEEDUP}x sooner`);
const as = approvals(mulberry32(1101), 1_000);
const ws = WAIT.map((w) => ({ how: w.how, ...wait(mulberry32(1102), as, w) }));
table(
  ["how the run waits", "worker-hours held, per 1,000 runs", "runs lost while waiting", "median hours to finish, runs that finished"],
  ws.map((w) => [w.how, w.workerHoursPer1000.toFixed(1), `${w.failed} of ${w.waits}`, w.medianHours.toFixed(2)]),
);

section(`[3/3] A deploy inserts a new step at step ${DEPLOY_AT} while 1,000 runs are in flight, 30% of them parked for 1-3 days`);
const fs = inFlight(mulberry32(1103), 1_000);
const ds = DEPLOY.map((d) => ({ how: d.how, ...deploy(fs, DEPLOY_AT, d) }));
table(
  ["how runs meet the new code", "runs failed", "runs that silently skipped the new step", "days both code paths stay in the code", "days old workers keep running"],
  ds.map((d) => [d.how, d.failed, d.skipped, d.codeDays, d.workerDays]),
);

result([
  `keeping runs in memory finished ${(rc[0]!.finished * 100).toFixed(1)}% and left ${rc[0]!.halfDonePer1000.toFixed(0)} per 1,000 half done; retrying from the start finished all of them but redid ${Math.round(rc[1]!.redonePer1000).toLocaleString("en-US")} minutes and ${rc[1]!.twicePer1000.toFixed(0)} side effects per 1,000 runs; checkpoints cut that to ${Math.round(rc[2]!.redonePer1000)} minutes and ${rc[2]!.twicePer1000.toFixed(0)} effects, and idempotency keys to ${rc[3]!.twicePer1000.toFixed(0)}`,
  `holding a worker through approvals kept ${ws[1]!.workerHoursPer1000.toFixed(1)} worker-hours per 1,000 runs and lost ${ws[1]!.failed} of ${ws[1]!.waits} waits; parking the run held none and lost none, and a notification cut the median from ${ws[2]!.medianHours.toFixed(2)} to ${ws[3]!.medianHours.toFixed(2)} hours`,
  `resuming old runs on new code silently skipped the new step in ${ds[0]!.skipped} runs, and replaying with checks failed ${ds[1]!.failed}; a version marker or pinning failed none, at the cost of ${ds[2]!.codeDays} days of both paths in the code or of old workers`,
]);
