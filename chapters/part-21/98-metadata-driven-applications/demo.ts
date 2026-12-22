import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { LAYOUTS, POLICIES, RULE_MS, UPDATES, additions, clients, fields, form, keystrokes, layoutCost, open, typing } from "./metadata-driven-applications.js";

section("MODEL: admins add custom fields, rules and layouts at runtime; the client renders whatever metadata the server sends");

section("[1/3] Metadata ahead of clients: 120 custom fields added over 180 days, a client release every 14 days, 2,000 record screens opened and saved");
const fs = fields(mulberry32(98), 120, 180);
const cs = clients(mulberry32(980), 2000, 180);
const opened = POLICIES.map((p) => cs.map((c) => open(fs, c, p)).reduce((a, b) => ({ broken: a.broken + (b.broken ? 1 : 0), hidden: a.hidden + b.hidden, wiped: a.wiped + b.wiped, fallback: a.fallback + b.fallback }), { broken: 0, hidden: 0, wiped: 0, fallback: 0 }));
const mobile = cs.filter((c) => c.mobile).length;
table(
  ["policy for a field type the client does not know", "screens that fail", "fields not shown", "values wiped on save", "fields shown read-only in a fallback"],
  POLICIES.map((p, i) => [p, opened[i]!.broken, opened[i]!.hidden, opened[i]!.wiped, opened[i]!.fallback]),
);

section("[2/3] Rules on every keystroke: computed fields, visibility and required rules, 1,000 keystrokes per form");
const rows: (string | number)[][] = [];
const at: Record<string, { evals: number; stale: number; rules: number }> = {};
for (const n of [50, 200, 1000]) {
  const rng = mulberry32(981 + n);
  const rules = form(rng, n);
  const { start, edits } = keystrokes(rng, rules, n, 1000);
  for (const how of UPDATES) {
    const r = typing(rules, start, edits, how);
    at[`${n}|${how}`] = { ...r, rules: rules.length };
    rows.push([n, rules.length, how, r.evals.toFixed(1), `${(r.evals * RULE_MS).toFixed(2)} ms`, r.stale]);
  }
}
table(["fields", "rules", "on each keystroke", "rules evaluated", "time per keystroke", "keystrokes that left a value stale"], rows);

section("[3/3] Layouts for 8 record types and 12 profiles, as admins add 60 fields over a year");
const adds = additions(mulberry32(982), 60);
const lay = LAYOUTS.map((how) => layoutCost(adds, how));
table(["approach", "layouts to maintain", "admin edits to add 60 fields", "visibility rules evaluated per render"], LAYOUTS.map((how, i) => [how, lay[i]!.layouts, lay[i]!.edits, lay[i]!.rulesPerRender.toFixed(1)]));

const big = (h: number) => at[`1000|${UPDATES[h]}`]!;
result([
  `failing on an unknown field type broke ${opened[0]!.broken} of 2000 screens (${mobile} of the 2000 ran on mobile, up to 60 days behind); skipping it and saving the whole record wiped ${opened[1]!.wiped} values`,
  `negotiating capabilities broke nothing, wiped nothing and showed ${opened[3]!.fallback} fields read-only in a widget the client knows`,
  `on a 1000-field form re-evaluating all ${big(0).rules} rules costs ${(big(0).evals * RULE_MS).toFixed(1)} ms a keystroke; the dependency graph evaluates ${big(2).evals.toFixed(1)} (${(big(2).evals * RULE_MS).toFixed(2)} ms); re-evaluating only direct readers left a value stale after ${big(1).stale} of 1000 keystrokes`,
  `a layout per record type and profile means ${lay[0]!.layouts} layouts and ${lay[0]!.edits} edits for 60 fields; a layout per record type with visibility rules, ${lay[1]!.layouts} layouts and ${lay[1]!.edits} edits, at ${lay[1]!.rulesPerRender.toFixed(1)} rules per render`,
]);
