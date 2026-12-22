import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { alertSpan, budgetSpent, firstFire, naiveAlerts, RULES, traffic, WINDOW_CHOICES } from "./slos-and-error-budgets.js";

const BUDGET = 0.01;
const PER_MIN = 100;
const DAY = 1_440;
const healthy = traffic(mulberry32(42), PER_MIN, () => 0.003);
const START = 10 * DAY;
const spike = traffic(mulberry32(43), PER_MIN, (m) => (m >= START ? 0.2 : 0.003));
const drift = traffic(mulberry32(44), PER_MIN, (m) => (m >= START ? 0.02 : 0.003));

const quietPages = RULES.map((r) => firstFire(healthy, r, BUDGET));
const delay = (t: typeof spike, i: number) => {
  const at = firstFire(t, RULES[i]!, BUDGET, START);
  return at === null ? null : at - START;
};
const fmt = (min: number | null) =>
  min === null ? "never" : min < 120 ? `${min} min` : min < 2 * DAY ? `${(min / 60).toFixed(1)} h` : `${(min / DAY).toFixed(1)} days`;

section("MODEL: SLO = 99% of page views have INP ≤ 200 ms over 28 days; 100 page views a minute, 0.3% slow when healthy");
section("[1/3] A healthy month");
table(
  ["alert", "alerts raised"],
  [
    ["last 5 minutes over 1% slow", naiveAlerts(healthy, BUDGET)],
    ...RULES.map((r, i) => [r.name, quietPages[i] === null ? 0 : "fired"]),
  ],
);
section("[2/3] From day 10: a release makes 20% of views slow, or a drift makes 2% slow");
table(
  ["alert", "20% slow: time to alert", "2% slow: time to alert"],
  RULES.map((r, i) => [r.name, fmt(delay(spike, i)), fmt(delay(drift, i))]),
);
const ROLLBACK = 3 * 60;
const rolledBack = traffic(mulberry32(43), PER_MIN, (m) => (m >= START && m < START + ROLLBACK ? 0.2 : 0.003));
const spans = WINDOW_CHOICES.map((c) => alertSpan(rolledBack, c, BUDGET, START, START + ROLLBACK)!);
section("[3/3] The 20% release is rolled back after 3 hours: how long each alert keeps firing after the fix");
table(
  ["alert", "time to alert", "still firing after the rollback"],
  WINDOW_CHOICES.map((c, i) => [c.how, fmt(spans[i]!.toAlert), fmt(spans[i]!.afterFix)]),
);
const after = spans.map((s) => fmt(s.afterFix));
const fast = delay(spike, 0)!;
const slow = delay(drift, 2)!;
result([
  `healthy month: the 5-minute threshold raises ${naiveAlerts(healthy, BUDGET)} alerts; the burn-rate alerts raise 0.`,
  `fast burn pages ${fast} min into a 20% regression (${(100 * (budgetSpent(spike, START + fast, BUDGET) - budgetSpent(spike, START - 1, BUDGET))).toFixed(1)}% of budget spent); slow burn tickets a 2% drift after ${(slow / 60).toFixed(1)} h.`,
  `rolled back after 3 h: a long window alone keeps firing ${after[0]} (1 h), ${after[2]} (6 h) and ${after[4]} (3 days) past the fix; its short window cuts that to ${after[1]}, ${after[3]} and ${after[5]}.`,
]);
