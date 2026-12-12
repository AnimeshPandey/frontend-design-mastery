import { result, section, table } from "../../../lib/demo-format.js";
import { greedy, optimum, payback, weeklySaving, wsjf, type BuildCase, type Initiative } from "./tech-debt-and-roi.js";

const CAPACITY = 20;
const items: Initiative[] = [
  { name: "checkout redesign", kind: "product", points: 11, value: 88 },
  { name: "remote build cache", kind: "debt", points: 10, value: 75 },
  { name: "flaky test quarantine and fixes", kind: "debt", points: 10, value: 74 },
  { name: "search autocomplete", kind: "product", points: 4, value: 20 },
  { name: "error monitoring for the SPA", kind: "debt", points: 3, value: 13 },
  { name: "onboarding tour", kind: "product", points: 2, value: 8 },
  { name: "design-token migration", kind: "debt", points: 8, value: 30 },
  { name: "framework major upgrade", kind: "debt", points: 12, value: 42 },
];

section(`MODEL: one quarter, ${CAPACITY} points of capacity, 8 candidate initiatives (value = cost of delay avoided, illustrative units)`);
section("[1/3] Picking the quarter's work");
const g = greedy(items, CAPACITY);
const o = optimum(items, CAPACITY);
table(
  ["initiative", "kind", "points", "value", "value per point", "greedy by value per point", "best combination"],
  items.map((i) => [i.name, i.kind, i.points, i.value, wsjf(i).toFixed(2), g.chosen.includes(i) ? "yes" : "", o.chosen.includes(i) ? "yes" : ""]),
);

section("[2/3] Payback of the remote build cache");
const build: BuildCase = { engineers: 60, runsPerDay: 5, minutesBefore: 24, minutesAfter: 9, waitShare: 0.4, hourlyCost: 100, investment: 40_000, weeklyRunCost: 1_200, rampWeeks: 4 };
const p = payback(build);
table(
  ["week", "net position"],
  [1, 2, 3, 4, 5, 6, 13, 26, 52].map((w) => [w, `${p.timeline[w - 1]! < 0 ? "-" : ""}$${Math.abs(Math.round(p.timeline[w - 1]!)).toLocaleString("en-US")}`]),
);

section("[3/3] How payback depends on the assumptions");
const cases: [string, Partial<BuildCase>][] = [
  ["as estimated (engineers wait for 40% of a run)", {}],
  ["engineers wait for 20% of a run", { waitShare: 0.2 }],
  ["engineers wait for 80% of a run", { waitShare: 0.8 }],
  ["cache only reaches 18 minutes", { minutesAfter: 18 }],
  ["adoption takes 12 weeks", { rampWeeks: 12 }],
  ["cache only reaches 23 minutes", { minutesAfter: 23 }],
];
const sens = cases.map(([name, c]) => ({ name, b: { ...build, ...c } }));
table(
  ["assumption", "saving per week at full adoption", "payback week"],
  sens.map(({ name, b }) => [name, `$${Math.round(weeklySaving(b)).toLocaleString("en-US")}`, payback(b).week ?? "never (within 2 years)"]),
);

const debtInOptimum = o.chosen.filter((i) => i.kind === "debt").length;
result([
  `ranking by value per point picks ${g.chosen.length} initiatives worth ${g.value}; the best combination is ${o.chosen.map((i) => i.name).join(" and ")}, worth ${o.value} (${Math.round(((o.value - g.value) / g.value) * 100)}% more), ${debtInOptimum} of them debt work.`,
  `the build cache saves $${Math.round(weeklySaving(build)).toLocaleString("en-US")} a week at full adoption and pays back its $40,000 in week ${p.week}; at a 20% wait share it pays back in week ${payback(sens[1]!.b).week}, and if it only cuts one minute it never does.`,
]);
