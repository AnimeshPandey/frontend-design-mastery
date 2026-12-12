import { result, section, table } from "../../../lib/demo-format.js";
import { PAGE, cost, findUnserializable, streaming, type Strategy } from "./rsc-and-islands.js";

class Money {
  constructor(
    readonly amount: number,
    readonly currency: string,
  ) {}
}

section("MODEL: a product page of 1220 DOM nodes; 5 components are interactive (search, gallery, add to cart, review filter, carousel)");
section("[1/3] What each rendering strategy ships and hydrates");
const strategies: Strategy[] = ["full hydration", "islands", "server components"];
const costs = strategies.map((s) => ({ s, ...cost(PAGE, s) }));
table(
  ["strategy", "JavaScript and data", "nodes hydrated", "main thread on a mid-range phone"],
  costs.map((x) => [x.s, `${x.js.toFixed(0)} KB`, x.hydrated, `${x.mainMs.toFixed(0)} ms`]),
);

section("[2/3] Props passed from server-rendered code into client components");
const props: [string, unknown][] = [
  ["gallery images", { images: ["/a.jpg", "/b.jpg"], startAt: 0 }],
  ["add to cart: price", { price: new Money(1999, "EUR") }],
  ["add to cart: handler", { onAdd: () => undefined }],
  ["review filter: tags", { tags: new Set(["fit", "quality"]) }],
  ["review filter: counts", { counts: new Map([["5 stars", 120]]) }],
  ["carousel: formatter", { format: new Intl.NumberFormat("en") }],
  ["carousel: items", { items: [{ id: 1, title: "Shoe" }] }],
  ["search box: config", { config: { placeholder: "Search", limit: 8 } }],
];
const checked = props.map(([name, value]) => ({ name, problems: findUnserializable(value) }));
table(["prop", "crosses the boundary", "problem"], checked.map((p) => [p.name, p.problems.length ? "no" : "yes", p.problems.join("; ") || "-"]));
const failing = checked.filter((p) => p.problems.length).length;

section("[3/3] Server rendering with three slow data sources: wait for all, or stream each Suspense boundary");
const boundaries = [
  { name: "product details", dataMs: 120 },
  { name: "recommendations", dataMs: 600 },
  { name: "reviews", dataMs: 900 },
];
const blocking = streaming(40, boundaries, false);
const streamed = streaming(40, boundaries, true);
table(["part", "arrives when waiting for everything", "arrives when streamed"], blocking.map((b, i) => [b.name, `${b.at} ms`, `${streamed[i]!.at} ms`]));

const [full, islands, rsc] = costs;
result([
  `full hydration ships ${full!.js.toFixed(0)} KB and hydrates ${full!.hydrated} nodes; islands ${islands!.js.toFixed(0)} KB and ${islands!.hydrated}; server components ${rsc!.js.toFixed(0)} KB and ${rsc!.hydrated} (main thread ${full!.mainMs.toFixed(0)}, ${islands!.mainMs.toFixed(0)} and ${rsc!.mainMs.toFixed(0)} ms).`,
  `${failing} of ${props.length} props cannot cross a client boundary (a function and two class instances); streaming shows the shell at ${streamed[0]!.at} ms and product details at ${streamed[1]!.at} ms instead of ${blocking[0]!.at} ms.`,
]);
