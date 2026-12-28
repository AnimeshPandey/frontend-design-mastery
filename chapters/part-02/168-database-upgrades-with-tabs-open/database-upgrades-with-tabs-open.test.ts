import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";
import { createDatabase, openCarefully, upgradeThrough, type Connection, type Migrations } from "./database-upgrades-with-tabs-open.js";

const migrations: Migrations = { 1: (db) => db.createStore("a"), 2: (db) => db.createStore("b"), 3: (db) => db.createStore("c") };

function openAt(database: ReturnType<typeof createDatabase>, version: number) {
  const events: string[] = [];
  let db: Connection | undefined;
  database.open(version, {
    upgradeneeded: (connection, from, to) => {
      events.push(`upgrade ${from} to ${to}`);
      upgradeThrough(migrations)(connection, from, to);
    },
    blocked: () => events.push("blocked"),
    success: (connection) => {
      db = connection;
      events.push("success");
    },
    error: (name) => events.push(name),
  });
  return { events, db: () => db! };
}

describe("database upgrades", () => {
  it("blocks on an old connection and holds every later open behind it", () => {
    const database = createDatabase();
    const old = openAt(database, 1);
    const next = openAt(database, 2);
    const third = openAt(database, 1);
    expect(next.events).toEqual(["blocked"]);
    expect(third.events).toEqual([]);
    old.db().close();
    expect(next.events).toEqual(["blocked", "upgrade 1 to 2", "success"]);
    expect(third.events).toEqual(["VersionError"]);
  });

  it("lets the upgrade through when the old tab closes on versionchange", () => {
    const database = createDatabase();
    let old!: Connection;
    let outdated = 0;
    const base = { version: 1, migrations, blocked: () => {}, outdated: () => outdated++, ready: (db: Connection) => (old = db), failed: () => {} };
    openCarefully(database, base);
    const next = openAt(database, 2);
    expect(next.events).toEqual(["upgrade 1 to 2", "success"]);
    expect(outdated).toBe(1);
    expect(() => old.begin()).toThrow("InvalidStateError");
  });

  it("waits without a blocked event while a closing tab finishes its transaction", () => {
    const database = createDatabase();
    const old = openAt(database, 1);
    old.db().onversionchange = () => old.db().close();
    const finish = old.db().begin();
    const next = openAt(database, 2);
    expect(next.events).toEqual([]);
    finish();
    expect(next.events).toEqual(["upgrade 1 to 2", "success"]);
  });

  it("leaves the old version in place when an upgrade throws", () => {
    const database = createDatabase();
    openAt(database, 1).db().close();
    const errors: string[] = [];
    database.open(2, { upgradeneeded: (db) => db.createStore("a"), error: (name) => errors.push(name) });
    expect(errors).toEqual(["AbortError"]);
    expect(database.version()).toBe(1);
    expect(database.stores()).toEqual(["a"]);
  });

  it("fails a request that closes during its own upgrade, and keeps the new version", () => {
    const database = createDatabase();
    const errors: string[] = [];
    database.open(1, { upgradeneeded: (db) => db.close(), error: (name) => errors.push(name) });
    expect(errors).toEqual(["AbortError"]);
    expect(database.version()).toBe(1);
    expect(openAt(database, 2).events).toEqual(["upgrade 1 to 2", "success"]);
  });

  it("aborts when a step is missing instead of skipping it", () => {
    const database = createDatabase();
    const errors: string[] = [];
    database.open(2, { upgradeneeded: upgradeThrough({ 2: migrations[2]! }), error: (name) => errors.push(name) });
    expect(errors).toEqual(["AbortError"]);
    expect(database.version()).toBe(0);
  });

  it("property: stepwise upgrades reach the same stores from any starting version", () => {
    const rng = mulberry32(168);
    for (let run = 0; run < 50; run++) {
      const database = createDatabase();
      let version = 0;
      while (version < 3) {
        version = rng.int(version + 1, 3);
        openAt(database, version).db().close();
      }
      expect(database.stores()).toEqual(["a", "b", "c"]);
    }
  });
});
