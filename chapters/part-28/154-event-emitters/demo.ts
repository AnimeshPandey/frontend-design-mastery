import { EventEmitter } from "node:events";
import { result, section, table } from "../../../lib/demo-format.js";
import { createEmitter, createLiveEmitter } from "./event-emitters.js";

type Bus = { on(fn: () => void): void; off(fn: () => void): void; emit(): void };

const mine = (make: typeof createEmitter): (() => Bus) => () => {
  const emitter = make<{ save: null }>();
  return {
    on: (fn) => void emitter.on("save", fn),
    off: (fn) => emitter.off("save", fn),
    emit: () => emitter.emit("save", null),
  };
};

const node = (): Bus => {
  const emitter = new EventEmitter();
  return { on: (fn) => void emitter.on("save", fn), off: (fn) => void emitter.off("save", fn), emit: () => void emitter.emit("save") };
};

const dom = (): Bus => {
  const target = new EventTarget();
  return {
    on: (fn) => target.addEventListener("save", fn),
    off: (fn) => target.removeEventListener("save", fn),
    emit: () => void target.dispatchEvent(new Event("save")),
  };
};

// Node reports a throwing EventTarget listener here, as a browser reports it in the console.
process.on("uncaughtException", () => {});

const SCENARIOS: [string, (bus: Bus, say: (s: string) => void) => void][] = [
  [
    "first listener removes itself",
    (bus, say) => {
      const a = () => {
        bus.off(a);
        say("a");
      };
      bus.on(a);
      bus.on(() => say("b"));
    },
  ],
  [
    "first removes the second",
    (bus, say) => {
      const b = () => say("b");
      bus.on(() => {
        say("a");
        bus.off(b);
      });
      bus.on(b);
    },
  ],
  [
    "first adds a third",
    (bus, say) => {
      let added = false;
      bus.on(() => {
        say("a");
        if (!added) bus.on(() => say("c"));
        added = true;
      });
      bus.on(() => say("b"));
    },
  ],
  [
    "same function added twice",
    (bus, say) => {
      const a = () => say("a");
      bus.on(a);
      bus.on(a);
    },
  ],
  [
    "first one throws",
    (bus, say) => {
      bus.on(() => {
        throw new Error("boom");
      });
      bus.on(() => say("b"));
    },
  ],
];

const BUSES = [mine(createLiveEmitter), mine(createEmitter), node, dom];

section("MODEL: two or three listeners, one emit");

section("[1/1] Which listeners ran");
const rows = SCENARIOS.map(([name, setup]) => [
  name,
  ...BUSES.map((make) => {
    const bus = make();
    const seen: string[] = [];
    setup(bus, (s) => seen.push(s));
    let threw = "";
    try {
      bus.emit();
    } catch {
      threw = " (emit throws)";
    }
    return (seen.join(" ") || "none") + threw;
  }),
]);
table(["case", "live array", "createEmitter", "Node EventEmitter", "Node EventTarget"], rows);

const differ = rows.filter((r) => r[3] !== r[4]).length;
result([
  `the live array skips a listener as soon as one removes itself.`,
  `Node's own two emitters disagree in ${differ} of ${rows.length} cases, so "like the real one" is not a specification.`,
]);
