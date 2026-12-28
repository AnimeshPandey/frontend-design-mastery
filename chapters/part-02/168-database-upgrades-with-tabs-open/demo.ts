import { result, section, table } from "../../../lib/demo-format.js";
import { createDatabase, openCarefully, upgradeThrough, type Connection, type Migrations } from "./database-upgrades-with-tabs-open.js";

const migrations: Migrations = {
  1: (db) => db.createStore("drafts"),
  2: (db) => db.createStore("outbox"),
  3: (db) => db.createStore("files"),
};

section("MODEL: several tabs share one database");

section("[1/3] An old tab never listens for versionchange, and the new release asks for version 2");
const database = createDatabase();
const heard: Record<string, string[]> = { "new tab, v2": [], "third tab, old code, v1": [] };
let old!: Connection;
database.open(1, { upgradeneeded: upgradeThrough(migrations), success: (db) => (old = db) });
const ask = (who: string, version: number) =>
  database.open(version, {
    upgradeneeded: upgradeThrough(migrations),
    blocked: () => heard[who]!.push("blocked"),
    success: () => heard[who]!.push("success"),
    error: (name) => heard[who]!.push(name),
  });
const seen = () => Object.values(heard).map((events) => events.join(", ") || "nothing");
ask("new tab, v2", 2);
ask("third tab, old code, v1", 1);
const waiting = seen();
old.close();
const after = seen();
table(
  ["when", ...Object.keys(heard)],
  [
    ["old tab still open", ...waiting],
    ["old tab closed", ...after],
  ],
);

section("[2/3] The old tab opened carefully, so it closes itself when asked");
const second = createDatabase();
const events: string[] = [];
let careful!: Connection;
const quiet = { version: 1, migrations, blocked: () => {}, outdated: () => events.push("old tab: asks for a reload"), ready: (db: Connection) => (careful = db), failed: () => {} };
openCarefully(second, quiet);
openCarefully(second, { ...quiet, version: 2, blocked: () => events.push("new tab: blocked"), outdated: () => {}, ready: () => events.push("new tab: ready") });
for (const line of events) console.log(line);
const late = (() => {
  try {
    careful.begin();
    return "started";
  } catch (error) {
    return (error as Error).message;
  }
})();
console.log(`old tab then saves a draft: ${late}`);

section("[3/3] Version 3 ships. Which upgrade code gives every visitor the same database?");
const writers: [string, (db: Connection, from: number) => void][] = [
  ["only the newest step", (db) => db.createStore("files")],
  ["create everything", (db) => ["drafts", "outbox", "files"].forEach((name) => db.createStore(name))],
  ["every step since theirs", (db, from) => upgradeThrough(migrations)(db, from, 3)],
];
const visit = (from: number, write: (db: Connection, from: number) => void) => {
  const site = createDatabase();
  if (from > 0) site.open(from, { upgradeneeded: upgradeThrough(migrations), success: (db) => db.close() });
  let failed = "";
  site.open(3, { upgradeneeded: (db, oldVersion) => write(db, oldVersion), error: (name) => (failed = name) });
  return failed ? `${failed}, stays at ${site.version()}` : site.stores().join(" ");
};
const rows = writers.map(([name, write]) => [name, visit(0, write), visit(2, write)]);
table(["upgrade code", "first visit", "had version 2"], rows);

result([
  `the old tab left the new one with "${waiting[0]}" and the third with "${waiting[1]}".`,
  `a tab that closes on versionchange let the upgrade through, and its next save threw ${late}.`,
  `only running every step since the visitor's version gave both visitors "${rows[2]![1]}".`,
]);
