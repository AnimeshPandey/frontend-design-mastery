import { section, table, result } from "../../../lib/demo-format.js";
import { FLEET, PLANS, replace, traffic, type Outcome } from "./a-deploy-that-drains.js";

const rows = Object.entries(PLANS).map(([name, plan]) => {
  const { outcomes, exitedAt } = replace(traffic(), plan, FLEET);
  const count = (outcome: Outcome) => outcomes.filter((o) => o === outcome).length;
  return [name, count("cut"), count("refused"), count("handed over"), (exitedAt - FLEET.signalAt) / 1000];
});

section("one instance replaced at second 10; the balancer keeps choosing it for 5 more seconds; 203 requests");
table(["plan", "cut", "refused", "handed over", "exit after (s)"], rows);

result([
  "with no handler 8 requests are cut and 26 are refused",
  "closing alone leaves kept connections in use until the process is killed",
  "listening for less than the routing lag still refuses callers",
  "one open stream holds the process to its limit until the server hands it over",
]);
