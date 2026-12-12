import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { DETECT, PROTECT, ROLLOUT, detect, incidents, merchants, pages, protect, rollout } from "./payment-pages-and-script-integrity.js";

section("MODEL: checkout pages of online merchants, under PCI DSS 4.0.1 requirements 6.4.3 (script inventory and integrity) and 11.6.1 (change detection)");

section("[1/3] 1,000 checkout pages for a year, 100 checkouts a day each; each third-party script is compromised with chance 0.4% a year, the merchant's own files with 2%");
const ps = pages(mulberry32(123), 1_000);
const pr = PROTECT.map((p) => ({ how: p.how, ...protect(ps, p) }));
table(
  ["what protects the payment page", "days skimming code ran, per 1,000 pages", "cards exposed", "script-days broken per page", "scripts on the payment page"],
  pr.map((r) => [r.how, r.skimDays.toFixed(0), r.cards.toFixed(0), r.broken.toFixed(0), String(r.scripts)]),
);

section("[2/3] 1,000 skimming incidents; 60% hide from scanners in data centres; 90% trigger a CSP or integrity violation in real browsers");
const is = incidents(mulberry32(1231), 1_000);
const dt = DETECT.map((p) => ({ how: p.how, ...detect(is, p) }));
table(
  ["how changes are noticed", "incidents never noticed", "noticed within a day", "days skimming ran, average"],
  dt.map((r) => [r.how, String(r.missed), String(r.withinDay), r.skimDays.toFixed(1)]),
);

section("[3/3] 1,000 merchants turn on enforcement; 5 of 25 scripts are missing from the inventory, 20% of those needed to pay; 8% already have a skimmer");
const ms = merchants(mulberry32(1232), 1_000);
const ro = ROLLOUT.map((p) => ({ how: p.how, ...rollout(ms, p) }));
table(
  ["how enforcement is rolled out", "checkouts broken per merchant", "days with nothing enforced", "skimmers still running"],
  ro.map((r) => [r.how, r.broken.toFixed(1), String(r.unprotected), String(r.skimmers)]),
);

result([
  `with nothing checked, skimming code ran ${pr[0]!.skimDays.toFixed(0)} days per 1,000 pages a year; a CSP allowlist cut that to ${pr[1]!.skimDays.toFixed(0)}; SRI with Integrity-Policy and a weekly check cut it to ${pr[2]!.skimDays.toFixed(0)} but broke ${pr[2]!.broken.toFixed(0)} script-days per page as vendors updated; moving card fields into the provider's iframe left ${pr[3]!.skimDays.toFixed(0)} with one script on the page`,
  `a weekly scan from a data centre never noticed ${dt[0]!.missed} of 1,000 incidents and a daily scan ${dt[1]!.missed}, because skimmers hide from scanners; reports from customers' browsers missed ${dt[2]!.missed}, and both together cut the average run from ${dt[0]!.skimDays.toFixed(1)} days to ${dt[3]!.skimDays.toFixed(1)}`,
  `enforcing the inventory at once broke ${ro[0]!.broken.toFixed(1)} checkouts per merchant; 14 days of report-only cut that to ${ro[1]!.broken.toFixed(1)} but allowing everything reported let ${ro[1]!.skimmers} skimmers onto the allowlist; reviewing each script kept that at ${ro[2]!.skimmers}, while never enforcing left all ${ro[3]!.skimmers} running`,
]);
