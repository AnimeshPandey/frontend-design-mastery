import { result, section } from "../../../lib/demo-format.js";
import { STRATEGIES, saveForm, simulate, standing, visits } from "./a-read-that-sees-your-write.js";

const people = visits();

section("2,000 users save once and read three times, with two replicas");
result([
  "where a read goes               old pages  change vanished  on the primary  longest wait",
  ...STRATEGIES.map(([name, strategy]) => {
    const { stale, gone, onPrimary, reads, longestWaitMs } = simulate(strategy, people);
    const share = `${((100 * onPrimary) / reads).toFixed(1)}%`;
    return `${name.padEnd(31)}${String(stale).padStart(10)}${String(gone).padStart(17)}${share.padStart(16)}${`${longestWaitMs} ms`.padStart(14)}`;
  }),
]);

section("An old page, then a save");
const before = { name: "Ada", email: "ada@old.example" };
const afterFirstSave = saveForm(before, { email: "ada@new.example" });
const secondSaveFromOldPage = saveForm(before, { name: "Ada L." });
result([`first save  ${JSON.stringify(afterFirstSave)}`, `second save ${JSON.stringify(secondSaveFromOldPage)}`, "the new email address is gone, and no request failed"]);

section("A failover: replica r2 is promoted with commits up to 90 of 100");
const forks = new Map([[2, 90]]);
const primary = { name: "r2", timeline: 2, lsn: 130 };
result([95, 80].map((lsn) => `a user who saw commit ${lsn} on timeline 1: the number says ${primary.lsn >= lsn ? "yes" : "no"}, the timeline says ${standing({ timeline: 1, lsn }, primary, forks)}`));
