import { describe, expect, it } from "vitest";
import { FRAME_SETUPS, createIframeModel, frameAudit } from "./iframe-isolation.js";
import { mulberry32 } from "../../../lib/rng.js";
import type { SandboxToken } from "./iframe-isolation.js";

describe("iframe isolation", () => {
  it("blocks scripts without allow-scripts", () => {
    const f = createIframeModel();
    f.setSandbox([]);
    expect(f.runScript().ran).toBe(false);
  });

  it("origin check rejects spoofs", () => {
    const f = createIframeModel();
    f.postMessage(
      { data: 1, origin: "https://evil" },
      { checkOrigin: true, allowedOrigin: "https://app.example" },
    );
    expect(f.rejected()).toBe(1);
    expect(f.spoofAccepted()).toBe(0);
  });
});

describe("property: origin checks", () => {
  const origins = ["https://app.example", "https://evil.example", "null", "https://app.example.evil"];
  const all: SandboxToken[] = ["allow-scripts", "allow-same-origin", "allow-forms", "allow-popups"];
  it("with a check, no spoofed message is accepted; without one, every spoof is; scripts run only with allow-scripts", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const checked = createIframeModel();
      const open = createIframeModel();
      let legit = 0;
      const n = rng.int(1, 30);
      for (let k = 0; k < n; k++) {
        const origin = origins[rng.int(0, origins.length - 1)]!;
        if (origin === "https://app.example") legit++;
        checked.postMessage({ data: k, origin }, { checkOrigin: true });
        open.postMessage({ data: k, origin });
      }
      expect([checked.accepted(), checked.rejected(), checked.spoofAccepted()]).toEqual([legit, n - legit, 0]);
      expect([open.accepted(), open.spoofAccepted()]).toEqual([n, n - legit]);
      const tokens = all.filter(() => rng.next() < 0.5);
      checked.setSandbox(tokens);
      expect(checked.runScript().ran).toBe(tokens.includes("allow-scripts"));
    }
  });
});

describe("frameAudit", () => {
  it("lets same-origin content lift its sandbox and keeps a separate origin contained", () => {
    expect(FRAME_SETUPS.map((x) => [frameAudit(x).attacks.length, frameAudit(x).escapes, frameAudit(x).widgetWorks])).toEqual([
      [6, false, true],
      [6, true, true],
      [5, false, true],
      [2, false, true],
      [1, false, false],
      [0, false, false],
    ]);
  });
});
