import { boundApprovals, createShop, flagApprovals, type Action, type Approvals } from "./approval-that-still-means-yes.js";
import { result, section, table } from "../../../lib/demo-format.js";

const MINUTE = 60_000;
const refund: Action = { tool: "refund", args: { order: "o-7", amount: 40 }, target: "o-7", version: 3 };
type Shop = ReturnType<typeof createShop>;
type Step = { approver?: string; between?: (shop: Shop) => void; action?: Action; times?: number; lose?: boolean };

function play(make: (shop: Shop) => Approvals, step: Step) {
  const shop = createShop({ loseFirstReply: step.lose });
  const approvals = make(shop);
  const request = approvals.propose("lee", refund);
  const approval = approvals.approve(request.id, step.approver ?? "mira", request.digest);
  step.between?.(shop);
  let refusal = approval.ok ? "" : approval.reason;
  for (let i = 0; i < (step.times ?? 1); i++) {
    try {
      const outcome = approvals.run(request.id, step.action ?? refund);
      if (!outcome.ok && !refusal) refusal = outcome.reason;
    } catch {
      // The caller saw an error and will try again.
    }
  }
  return shop.state.paid.length ? `paid ${shop.state.paid.join(" + ")}` : `refused: ${refusal}`;
}

const scenarios: [string, Step][] = [
  ["approved and run once", {}],
  ["amount changed after the yes", { action: { ...refund, args: { order: "o-7", amount: 4000 } } }],
  ["run button pressed twice", { times: 2 }],
  ["reply lost, run again", { times: 2, lose: true }],
  ["run an hour later", { between: (shop) => (shop.state.time += 60 * MINUTE) }],
  ["requester approves it", { approver: "lee" }],
  ["order changed since review", { between: (shop) => shop.state.version++ }],
  ["approver left the team", { between: (shop) => shop.state.approvers.delete("mira") }],
];

section("one refund of 40, proposed by lee, approved, then run");
table(
  ["what happens", "a flag", "a bound approval"],
  scenarios.map(([name, step]) => [name, play((shop) => flagApprovals(shop.world), step), play((shop) => boundApprovals(shop.world, 15 * MINUTE), step)]),
);
result([
  "A flag records that somebody said yes. It does not record to what, for how long or how often.",
  "Bind the yes to one exact action, check it again when you run it and give the effect a key.",
]);
