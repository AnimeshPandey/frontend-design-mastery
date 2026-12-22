import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../../lib/rng.js";

const APP = "https://app.example.com";
const SAFE = { appOrigin: APP, frameSrc: "https://run.example-usercontent.net/a1", sandbox: "allow-scripts", csp: "default-src 'none'; script-src 'unsafe-inline'" };

describe("Challenge 1: check how a generated-code frame is set up", () => {
  it("passes a scripts-only frame on a separate site with the network blocked", async () => {
    // @ts-expect-error challenge
    const { checkFrame } = await import("./running-generated-code-safely.js");
    expect(checkFrame(SAFE)).toEqual([]);
    expect(checkFrame({ ...SAFE, sandbox: "  allow-scripts   allow-forms ", csp: "connect-src 'none'; img-src data:" })).toEqual([]);
    expect(checkFrame({ ...SAFE, sandbox: "allow-scripts allow-top-navigation-to-custom-protocols" })).toEqual([]);
  });

  it("lists every problem in a fixed order", async () => {
    // @ts-expect-error challenge
    const { checkFrame } = await import("./running-generated-code-safely.js");
    expect(checkFrame({ appOrigin: APP, frameSrc: "https://cdn.example.com/run", sandbox: undefined, csp: "" })).toEqual(["no sandbox", "shares the app's domain", "network not blocked"]);
    expect(checkFrame({ ...SAFE, sandbox: "allow-scripts allow-same-origin allow-top-navigation-by-user-activation allow-popups-to-escape-sandbox allow-everything" })).toEqual([
      "scripts and same origin together",
      "can navigate the app's page",
      "popups escape the sandbox",
      "unknown sandbox token: allow-everything",
    ]);
  });

  it("reads CSP the way browsers do: connect-src overrides default-src, the first duplicate wins, names ignore case", async () => {
    // @ts-expect-error challenge
    const { checkFrame } = await import("./running-generated-code-safely.js");
    expect(checkFrame({ ...SAFE, csp: "default-src 'none'; connect-src https://api.example.com" })).toEqual(["network not blocked"]);
    expect(checkFrame({ ...SAFE, csp: "CONNECT-SRC 'none'; connect-src *" })).toEqual([]);
    expect(checkFrame({ ...SAFE, csp: "connect-src *; connect-src 'none'" })).toEqual(["network not blocked"]);
    expect(checkFrame({ ...SAFE, frameSrc: "http://app.example.com:8080/x" })).toEqual(["shares the app's domain"]);
  });
});

describe("Challenge 2: the host side of the bridge a generated app calls", () => {
  const setup = async (confirmAnswer = true) => {
    // @ts-expect-error challenge
    const { createBridge } = await import("./running-generated-code-safely.js");
    const frame = {};
    const saved: unknown[] = [];
    const asked: string[] = [];
    const bridge = createBridge({
      frame,
      maxPerMinute: 3,
      confirm: (method: string) => {
        asked.push(method);
        return confirmAnswer;
      },
      methods: {
        rows: { run: (args: { limit: number }) => [1, 2, 3].slice(0, args.limit) },
        save: { write: true, run: (args: unknown) => (saved.push(args), "saved") },
        boom: { run: () => { throw new Error("no such chart"); } },
      },
    });
    return { bridge, frame, saved, asked };
  };

  it("answers calls from its own sandboxed frame, and ignores everything else", async () => {
    const { bridge, frame } = await setup();
    expect(bridge.receive({ source: frame, origin: "null", data: { id: "1", method: "rows", args: { limit: 2 } } }, 0)).toEqual({ id: "1", ok: true, result: [1, 2] });
    expect(bridge.receive({ source: {}, origin: "null", data: { id: "2", method: "rows", args: { limit: 2 } } }, 0)).toBeNull();
    expect(bridge.receive({ source: frame, origin: APP, data: { id: "3", method: "rows", args: { limit: 2 } } }, 0)).toBeNull();
    expect(bridge.receive({ source: frame, origin: "null", data: "rows" }, 0)).toEqual({ id: null, ok: false, error: "bad request" });
    expect(bridge.receive({ source: frame, origin: "null", data: { id: "4", method: "toString" } }, 0)).toEqual({ id: "4", ok: false, error: "unknown method" });
    expect(bridge.receive({ source: frame, origin: "null", data: { id: "5", method: "boom" } }, 0)).toEqual({ id: "5", ok: false, error: "no such chart" });
  });

  it("asks before a write, and limits calls per minute", async () => {
    const { bridge, frame, saved, asked } = await setup(false);
    expect(bridge.receive({ source: frame, origin: "null", data: { id: "a", method: "save", args: { n: 1 } } }, 0)).toEqual({ id: "a", ok: false, error: "declined" });
    expect(saved).toEqual([]);
    expect(asked).toEqual(["save"]);
    bridge.receive({ source: frame, origin: "null", data: { id: "b", method: "rows", args: { limit: 1 } } }, 10);
    bridge.receive({ source: frame, origin: "null", data: { id: "c", method: "rows", args: { limit: 1 } } }, 20);
    expect(bridge.receive({ source: frame, origin: "null", data: { id: "d", method: "rows", args: { limit: 1 } } }, 30)).toEqual({ id: "d", ok: false, error: "rate limited" });
    expect(bridge.receive({ source: frame, origin: "null", data: { id: "e", method: "rows", args: { limit: 1 } } }, 60)).toEqual({ id: "e", ok: true, result: [1] });
  });

  it("property: a write never runs without a yes, whatever the frame sends", async () => {
    const rng = mulberry32(117);
    for (const answer of [true, false]) {
      const { bridge, frame, saved, asked } = await setup(answer);
      for (let i = 0; i < 300; i++) {
        const method = ["rows", "save", "boom", "constructor", "__proto__"][rng.int(0, 4)];
        bridge.receive({ source: rng.next() < 0.8 ? frame : {}, origin: rng.next() < 0.9 ? "null" : APP, data: { id: String(i), method, args: { limit: 1 } } }, i * 30);
      }
      expect(saved.length).toBe(answer ? asked.length : 0);
    }
  });
});
