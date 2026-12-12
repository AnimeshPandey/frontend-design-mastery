import { result, section, table } from "../../../lib/demo-format.js";
import { bffPlan, graphqlPlan, ORDER_PAGE, ORDER_VIEW, resolveOrders, restPlan, RTT_MS } from "./api-styles-and-bff.js";

const rest = restPlan(ORDER_PAGE);
const gql = graphqlPlan(ORDER_PAGE);
const bff = bffPlan(ORDER_PAGE, ORDER_VIEW);
const N = 50;
const naive = await resolveOrders(N, false);
const batched = await resolveOrders(N, true);

section(`MODEL: an order page needing ${ORDER_PAGE.length} resource types (${ORDER_PAGE.map((r) => r.name).join(", ")}), RTT ${RTT_MS} ms`);
section("[1/3] One screen, three API styles");
table(
  ["style", "requests", "round trips", "latency ms", "bytes"],
  [
    ["REST fan-out", rest.requests, rest.roundTrips, rest.latencyMs, rest.bytes],
    ["GraphQL", gql.requests, gql.roundTrips, gql.latencyMs, gql.bytes],
    ["BFF endpoint", bff.requests, bff.roundTrips, bff.latencyMs, bff.bytes],
  ],
);
section(`[2/3] Resolving ${N} orders and each order's customer on the server`);
table(
  ["resolver", "backend calls"],
  [
    ["one call per customer (N+1)", naive],
    ["batched loader", batched],
  ],
);
section("[3/3] What the numbers mean");
section("  REST pays round trips, GraphQL pays generic payload, a BFF pays an endpoint per screen; all three need batching behind them.");
result([
  `REST ${rest.requests} requests over ${rest.roundTrips} round trips (${rest.bytes} B); GraphQL 1 request (${gql.bytes} B); BFF 1 request (${bff.bytes} B).`,
  `N+1: ${naive} backend calls for ${N} orders, ${batched} with a batched loader.`,
]);
