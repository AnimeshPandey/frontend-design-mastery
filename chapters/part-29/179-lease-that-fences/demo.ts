import { section, table, result } from "../../../lib/demo-format.js";
import { GUARDS, SCHEDULES, play, type Guard } from "./lease-that-fences.js";

const cell = (guard: Guard, i: number): string => {
  const total = play(guard, SCHEDULES[i]!);
  return total === 300 ? "300" : `${total} lost`;
};

section("A adds 100, B adds 200, A sleeps past its lease. Right total: 300");
table(["guard", "before check", "after check", "after, B mid job"], GUARDS.map((g) => [g, cell(g, 0), cell(g, 1), cell(g, 2)]));

result([
  "checking that you still hold the lock helps only if you sleep before the check",
  "fencing works once the store has seen the newer token, so fence the read too",
  "compare and set needs no lease to be correct here; the lease only saves repeated work",
]);
