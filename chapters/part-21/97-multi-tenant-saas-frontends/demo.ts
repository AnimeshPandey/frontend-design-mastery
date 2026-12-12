import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { ENTITLEMENTS, FEATURES, STRATEGIES, THEMES, decide, run, sessions, tenants, theming, truth, visits } from "./multi-tenant-saas-frontends.js";

section("MODEL: a B2B app where people belong to 2-4 tenants (workspaces) and switch between them, sometimes with two tabs open on different tenants");

section("[1/3] 1,000 sessions of 40 actions: views, writes and tenant switches");
const ss = sessions(mulberry32(97), 1000);
const totals = STRATEGIES.map((st) => ss.map((s) => run(s, st)).reduce((a, b) => ({ views: a.views + b.views, leaks: a.leaks + b.leaks, writes: a.writes + b.writes, wrongWrites: a.wrongWrites + b.wrongWrites, hits: a.hits + b.hits, entries: a.entries + b.entries })));
table(
  ["strategy", "renders showing another tenant's rows", "writes sent to the wrong tenant", "cache hits", "cache entries kept"],
  STRATEGIES.map((st, i) => {
    const t = totals[i]!;
    return [st.name, `${t.leaks} of ${t.views}`, `${t.wrongWrites} of ${t.writes}`, `${((t.hits / t.views) * 100).toFixed(1)}%`, t.entries];
  }),
);

section("[2/3] 200 tenants x 20 features, checked at the end of a 9-hour day (upgrades, trials ending, sales overrides, a grandfathered plan)");
const ts = tenants(mulberry32(970), 200);
const end = 9 * 3_600_000;
const ent = ENTITLEMENTS.map((how) => {
  let shown = 0;
  let hidden = 0;
  const wrongTenants = new Set<number>();
  ts.forEach((t, i) => {
    for (const f of FEATURES) {
      const d = decide(t, f, end, how);
      const real = truth(t, f, end);
      if (d && !real) { shown++; wrongTenants.add(i); }
      if (!d && real) { hidden++; wrongTenants.add(i); }
    }
  });
  return [how, shown, hidden, `${wrongTenants.size} of ${ts.length}`];
});
table(["how the UI decides", "features shown but not entitled", "features hidden but entitled", "tenants with a wrong screen"], ent);

section("[3/3] White-label branding for 500 tenants: 2,000 first visits");
const vs = visits(mulberry32(971), 2000);
const p75 = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length * 0.75)]!;
const th = THEMES.map((how) => {
  const r = vs.map((v) => theming(how, 500, v));
  return { how, builds: r[0]!.builds, cdn: r[0]!.cdnObjects, flash: p75(r.map((x) => x.wrongBrandMs)), switchKb: r[0]!.switchKb };
});
table(["approach", "builds per release", "CDN objects per release", "default brand shown first, 75th percentile", "download to switch tenant"], th.map((x) => [x.how, x.builds, x.cdn, `${x.flash} ms`, `${x.switchKb} KB`]));

result([
  `cache keys without the tenant showed another tenant's rows in ${totals[0]!.leaks} of ${totals[0]!.views} renders; the tenant in the URL and in every key showed none and kept a ${((totals[3]!.hits / totals[3]!.views) * 100).toFixed(1)}% hit rate, against ${((totals[1]!.hits / totals[1]!.views) * 100).toFixed(1)}% when caches are cleared on each switch`,
  `a tenant kept in a cookie sent ${totals[2]!.wrongWrites} of ${totals[2]!.writes} writes to the wrong tenant when two tabs were open, even with scoped cache keys`,
  `a plan matrix in the bundle got ${ent[0]![1]} features shown and ${ent[0]![2]} hidden wrongly; entitlements fetched at sign-in ${ent[1]![1]} and ${ent[1]![2]} by the end of the day; refreshed on change, none`,
  `a build per tenant means ${th[0]!.builds} builds per release; fetching the theme after start shows the default brand for ${th[1]!.flash} ms at the 75th percentile; inlining it at the edge, 0 ms with one build`,
]);
