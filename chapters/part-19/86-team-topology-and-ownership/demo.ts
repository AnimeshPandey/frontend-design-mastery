import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { MODULES, byLayer, cluster, crossTeam, history, ownershipFromClusters, viaReleases } from "./team-topology-and-ownership.js";

const N = 2_000;
const prs = history(mulberry32(86), N);
section(`MODEL: ${N} pull requests over ${MODULES.length} front-end modules (6 product areas x 4 layers + 4 shared modules)`);

section("[1/3] Teams by layer: components, state and data, pages and routing, API clients");
const layer = crossTeam(prs, byLayer);
const involved = (own: Record<string, string>, team: string) => prs.filter((p) => p.modules.some((m) => own[m] === team)).length / N;
const layerTeams = [...new Set(Object.values(byLayer))];
table(
  ["team", "modules owned", "pull requests that need this team"],
  layerTeams.map((t) => [t, Object.values(byLayer).filter((x) => x === t).length, `${(involved(byLayer, t) * 100).toFixed(0)}%`]),
);

section("[2/3] Clusters found from which modules change together");
const groups = cluster(prs, MODULES, 0.08);
let k = 0;
table(["cluster", "modules"], groups.map((g) => [g.length === 1 ? "platform (shared)" : `cluster ${++k}`, g.join(", ")]));
const byCluster = ownershipFromClusters(groups);
const clustered = crossTeam(prs, byCluster);
const released = crossTeam(viaReleases(prs), byCluster);

section("[3/3] Pull requests that need more than one team");
const teams = (o: Record<string, string>) => new Set(Object.values(o)).size;
table(
  ["ownership", "teams", "pull requests touching 2+ teams", "teams per pull request", "lead time (1 day + 1.5 per extra team)"],
  [
    ["by layer", teams(byLayer), `${(layer.share * 100).toFixed(0)}%`, layer.meanTeams.toFixed(2), `${layer.leadDays.toFixed(2)} days`],
    ["by co-change cluster, shared modules to a platform team", teams(byCluster), `${(clustered.share * 100).toFixed(0)}%`, clustered.meanTeams.toFixed(2), `${clustered.leadDays.toFixed(2)} days`],
    ["same, and the platform ships shared modules as versioned releases", teams(byCluster), `${(released.share * 100).toFixed(0)}%`, released.meanTeams.toFixed(2), `${released.leadDays.toFixed(2)} days`],
  ],
);

result([
  `owned by layer, ${(layer.share * 100).toFixed(0)}% of ${N} pull requests touch 2 or more teams; re-sliced by co-change clusters, ${(clustered.share * 100).toFixed(0)}% do, and mean lead time falls from ${layer.leadDays.toFixed(2)} to ${clustered.leadDays.toFixed(2)} days.`,
  `clustering found ${groups.filter((g) => g.length > 1).length} product-area clusters and ${groups.filter((g) => g.length === 1).length} shared modules that change with everything; when the platform team ships those as versioned releases, ${(released.share * 100).toFixed(0)}% of pull requests still cross teams.`,
]);
