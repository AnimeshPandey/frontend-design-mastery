/** A small model of how a browser opens one IndexedDB database from several tabs. */
export interface Connection {
  /** What the tab does when another open asks for a newer version. */
  onversionchange?: () => void;
  createStore(name: string): void;
  stores(): string[];
  /** Start a transaction. Call the returned function when it finishes. */
  begin(): () => void;
  close(): void;
}

export interface OpenHandlers {
  upgradeneeded?: (db: Connection, oldVersion: number, newVersion: number) => void;
  blocked?: () => void;
  success?: (db: Connection) => void;
  error?: (name: "VersionError" | "AbortError") => void;
}

interface Tab {
  db: Connection;
  closing: boolean;
  running: number;
}

export function createDatabase() {
  let version = 0;
  let stores: string[] = [];
  const open: Tab[] = [];
  const queue: { wanted: number; on: OpenHandlers; asked: boolean }[] = [];
  let working = false;

  function connect(): Tab {
    const tab = { closing: false, running: 0 } as Tab;
    const drop = () => {
      if (!tab.closing || tab.running > 0 || !open.includes(tab)) return;
      open.splice(open.indexOf(tab), 1);
      work();
    };
    tab.db = {
      createStore(name) {
        if (stores.includes(name)) throw new Error("ConstraintError");
        stores.push(name);
      },
      stores: () => [...stores],
      begin() {
        if (tab.closing) throw new Error("InvalidStateError");
        tab.running++;
        return () => {
          tab.running--;
          drop();
        };
      },
      close() {
        tab.closing = true;
        drop();
      },
    };
    return tab;
  }

  // Requests are handled one at a time, in the order they were made.
  function work() {
    if (working) return;
    working = true;
    try {
      drain();
    } finally {
      working = false;
    }
  }

  function drain() {
    for (let request = queue[0]; request; request = queue[0]) {
      const { wanted, on } = request;
      if (wanted < version) {
        queue.shift();
        on.error?.("VersionError");
        continue;
      }
      if (wanted > version && !request.asked) {
        request.asked = true;
        for (const tab of [...open]) if (!tab.closing) tab.db.onversionchange?.();
        if (open.some((tab) => !tab.closing)) on.blocked?.();
      }
      // Wait for every other connection to be gone. The request stays at the head of the queue.
      if (wanted > version && open.length > 0) break;
      queue.shift();
      const tab = connect();
      if (wanted > version) {
        const before = { version, stores: [...stores] };
        const oldVersion = version;
        version = wanted;
        try {
          on.upgradeneeded?.(tab.db, oldVersion, wanted);
        } catch {
          ({ version, stores } = before);
          on.error?.("AbortError");
          continue;
        }
      }
      // Closed during the upgrade: the new version stays, and the request fails.
      if (tab.closing) {
        on.error?.("AbortError");
        continue;
      }
      open.push(tab);
      on.success?.(tab.db);
    }
  }

  return {
    open(wanted: number, on: OpenHandlers = {}) {
      queue.push({ wanted, on, asked: false });
      work();
    },
    version: () => version,
    stores: () => [...stores],
  };
}

export type Database = ReturnType<typeof createDatabase>;
export type Migrations = Record<number, (db: Connection) => void>;

/** One step for each version, in order, from wherever this browser is today. */
export function upgradeThrough(migrations: Migrations) {
  return (db: Connection, oldVersion: number, newVersion: number) => {
    for (let step = oldVersion + 1; step <= newVersion; step++) {
      const run = migrations[step];
      if (!run) throw new Error(`missing upgrade step ${step}`);
      run(db);
    }
  };
}

export interface CarefulOpen {
  version: number;
  migrations: Migrations;
  /** Another tab is in the way. Ask the reader to close it. */
  blocked: () => void;
  /** A newer version wants in. This tab has closed its connection and should ask for a reload. */
  outdated: () => void;
  ready: (db: Connection) => void;
  failed: (name: "VersionError" | "AbortError") => void;
}

export function openCarefully(database: Database, options: CarefulOpen) {
  database.open(options.version, {
    upgradeneeded: upgradeThrough(options.migrations),
    blocked: options.blocked,
    success: (db) => {
      db.onversionchange = () => {
        db.close();
        options.outdated();
      };
      options.ready(db);
    },
    error: options.failed,
  });
}

export function stepsToRun(oldVersion: number, newVersion: number, available: number[]): number[] {
  if (newVersion < oldVersion) throw new RangeError("the database is newer than this code");
  const steps: number[] = [];
  for (let step = oldVersion + 1; step <= newVersion; step++) {
    if (!available.includes(step)) throw new Error(`no upgrade step for version ${step}`);
    steps.push(step);
  }
  return steps;
}

export function openOutcome(
  requested: number,
  current: number,
  connections: { closesWhenAsked: boolean; busy: boolean }[],
): "VersionError" | "open" | "upgrade" | "waiting" | "blocked" {
  if (requested < current) return "VersionError";
  if (requested === current) return "open";
  if (connections.some((c) => !c.closesWhenAsked)) return "blocked";
  return connections.some((c) => c.busy) ? "waiting" : "upgrade";
}
