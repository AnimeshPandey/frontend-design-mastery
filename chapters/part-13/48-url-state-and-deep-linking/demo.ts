import { result, section, table } from "../../../lib/demo-format.js";
import { mulberry32 } from "../../../lib/rng.js";
import { fromSearch, shareLinks, toSearch, typeQuery } from "./url-state-and-deep-linking.js";

const LINKS = 100;
const memory = shareLinks(mulberry32(42), LINKS, "memory");
const url = shareLinks(mulberry32(42), LINKS, "url");
const QUERY = "wireless noise cancelling headphones usb";
const pushEvery = typeQuery(QUERY, "push");
const replace = typeQuery(QUERY, "replace-then-push");
const hostile = fromSearch("min=-50&max=9e9&rating=banana&sort=<script>&brand=acme&brand=acme");

section("MODEL: a product search with 8 facets (q, category, brands, min, max, rating, in stock, sort)");
section(`[1/3] ${LINKS} seeded filter states shared as links`);
table(
  ["state lives in", "links reproduced"],
  [
    ["component memory", `${memory.reproduced} of ${LINKS}`],
    ["URL search params", `${url.reproduced} of ${LINKS}`],
  ],
);
section(`[2/3] Typing a ${QUERY.length}-character query`);
table(
  ["history policy", "history entries", "Back presses to leave"],
  [
    ["pushState per keystroke", pushEvery.entries, pushEvery.backsToLeave],
    ["replaceState while typing", replace.entries, replace.backsToLeave],
  ],
);
section("[3/3] A hand-edited link is parsed, not trusted");
section(`  min=-50&max=9e9&rating=banana&sort=<script>&brand=acme&brand=acme → ${toSearch(hostile) || "(defaults)"}`);
result([
  `shared links: memory reproduces ${memory.reproduced} of ${LINKS}, URL state ${url.reproduced} of ${LINKS}.`,
  `history entries for a ${QUERY.length}-keystroke query: ${pushEvery.entries} with push per keystroke, ${replace.entries} with replace.`,
]);
