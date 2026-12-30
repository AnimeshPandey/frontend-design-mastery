import { result, section, table } from "../../../lib/demo-format.js";
import { GESTURES } from "./gestures.js";
import { naiveReplay, replay } from "./swipe-without-fighting-scroll.js";

section("MODEL: a mail row 320 px wide that archives on a swipe; 7 recorded gestures");

const rows = GESTURES.map((g) => ({ ...g, naive: naiveReplay(g.samples), careful: replay(g.samples) }));
const word = (archived: boolean) => (archived ? "archived" : "kept");
table(["gesture", "person wanted", "distance only", "recogniser"], rows.map((r) => [r.name, word(r.meant), word(r.naive), word(r.careful)]));

const wrong = (key: "naive" | "careful", archived: boolean) => rows.filter((r) => r[key] === archived && r.meant !== archived).length;
result([
  `distance only archived ${wrong("naive", true)} rows nobody asked for and missed ${wrong("naive", false)} flick.`,
  `the recogniser archived ${wrong("careful", true)} unwanted rows and missed ${wrong("careful", false)}.`,
]);
