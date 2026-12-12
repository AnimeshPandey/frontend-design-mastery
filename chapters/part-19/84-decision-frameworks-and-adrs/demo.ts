import { result, section, table } from "../../../lib/demo-format.js";
import { REVIEW, flipPoint, isOneWay, review, totals, winner, type Decision, type Matrix, type Policy } from "./decision-frameworks-and-adrs.js";

const m: Matrix = {
  options: ["client-side SPA", "SSR with hydration", "static pages + islands", "server components"],
  criteria: ["performance", "team familiarity", "SEO", "interactivity", "operating cost"],
  scores: [
    [2, 5, 2, 5, 5],
    [3, 4, 5, 4, 3],
    [5, 2, 5, 3, 4],
    [4, 2, 5, 4, 3],
  ],
};
const w = [0.3, 0.25, 0.15, 0.15, 0.15];

section("MODEL: choosing a rendering strategy for a new product area with a weighted decision matrix (scores 1-5, illustrative)");
section("[1/3] Weighted scores");
const t = totals(m, w);
table(["option", ...m.criteria.map((c, j) => `${c} (${w[j]})`), "weighted total"], m.options.map((o, i) => [o, ...m.scores[i]!, t[i]!.toFixed(2)]));

section("[2/3] How far each weight must move before the winner changes");
const flips = m.criteria.map((c, j) => ({ c, f: flipPoint(m, w, j) }));
table(
  ["criterion", "weight", "change that flips the winner", "new winner"],
  flips.map(({ c, f }, j) => [c, w[j]!, f ? `${f.delta > 0 ? "+" : ""}${f.delta.toFixed(3)}` : "none", f?.to ?? "-"]),
);
const fragile = flips.filter((x) => x.f).sort((a, b) => Math.abs(a.f!.delta) - Math.abs(b.f!.delta))[0]!;

section("[3/3] Twelve decisions from one quarter: review depth by policy");
const ds: Decision[] = [
  { name: "rendering strategy for the product area", undoWeeks: 26, teams: 4 },
  { name: "state management library", undoWeeks: 12, teams: 3 },
  { name: "date formatting library", undoWeeks: 0.5, teams: 1 },
  { name: "feature flag vendor", undoWeeks: 6, teams: 5 },
  { name: "import-order lint rule", undoWeeks: 0.2, teams: 1 },
  { name: "prop naming in one feature", undoWeeks: 0.5, teams: 1 },
  { name: "monorepo build tool", undoWeeks: 10, teams: 6 },
  { name: "chart library for one dashboard", undoWeeks: 1.5, teams: 1 },
  { name: "auth session model", undoWeeks: 20, teams: 8 },
  { name: "CSS naming in one package", undoWeeks: 1, teams: 1 },
  { name: "analytics event schema", undoWeeks: 8, teams: 4 },
  { name: "toast component", undoWeeks: 0.3, teams: 1 },
];
const oneWay = ds.filter(isOneWay).length;
const policies: Policy[] = ["heavy review for every decision", "light review for every decision", "review depth by door type"];
const runs = policies.map((p) => ({ p, ...review(ds, p) }));
table(
  ["policy", "reviewer hours", "days decisions wait", "one-way doors reviewed lightly", "expected rework (engineer-weeks)"],
  runs.map((r) => [r.p, r.hours, r.waitDays, r.underReviewed, r.reworkWeeks.toFixed(1)]),
);

const [heavy, light, byDoor] = runs;
result([
  `${winner(m, w)} wins with ${Math.max(...t).toFixed(2)}, but moving the ${fragile.c} weight by ${fragile.f!.delta > 0 ? "+" : ""}${fragile.f!.delta.toFixed(3)} hands it to ${fragile.f!.to}; record which weight the decision rests on.`,
  `${oneWay} of ${ds.length} decisions are one-way doors; reviewing by door type costs ${byDoor!.hours} reviewer hours against ${heavy!.hours} for heavy review of everything, with ${byDoor!.reworkWeeks.toFixed(1)} expected rework weeks against ${heavy!.reworkWeeks.toFixed(1)}, while light review of everything risks ${light!.reworkWeeks.toFixed(1)} (wrong-call rates ${REVIEW.wrongCallHeavy} and ${REVIEW.wrongCallLight}, illustrative).`,
]);
