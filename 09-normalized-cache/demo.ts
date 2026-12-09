import { result, section, table } from "../lib/demo-format.js";
import { EntityStore } from "./normalized-cache.js";

type User = { id: string; name: string; score: number };

const store = new EntityStore<User>();
const users: User[] = [
  { id: "u1", name: "Ada", score: 10 },
  { id: "u2", name: "Ben", score: 20 },
  { id: "u3", name: "Cyd", score: 30 },
];
store.upsertMany(users);
store.setList("feed", ["u1", "u2", "u3"]);
store.setList("leaderboard", ["u3", "u1", "u2"]);
store.setList("dms", ["u2", "u1"]);

// Denormalized copies would need 3 patches; normalized needs 1.
store.updateEntity("u1", { name: "Ada Lovelace", score: 99 });

const feeds = store.listEntities("feed");
const board = store.listEntities("leaderboard");
const dms = store.listEntities("dms");
const nameFrom = (list: User[]) => list.find((u) => u.id === "u1")?.name ?? "";

section("SIMULATION: 3 lists sharing user entities; one patch to u1");
section("[1/3] One write, three list reads");
table(
  ["list", "u1 name after 1 updateEntity"],
  [
    ["feed", nameFrom(feeds)],
    ["leaderboard", nameFrom(board)],
    ["dms", nameFrom(dms)],
  ],
);
section("[2/3] What changed");
section("  Lists store ids only; updateEntity patched the single entity record.");
section("  A denormalized tree would have needed one patch per list copy.");
section("[3/3] What the numbers mean");
section("  Normalization makes fan-out updates O(1) entity writes.");
result([
  `1 updateEntity → feed/leaderboard/dms all show "${nameFrom(feeds)}".`,
  "Shared entities: one write updates N lists.",
]);
