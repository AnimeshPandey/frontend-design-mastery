import { describe, expect, it } from "vitest";
import {
  createBrowserStorage,
  httpOnlyBlocksJsAccess,
  SCHEMES,
  theftHours,
} from "./tokens-and-storage.js";
import { mulberry32 } from "../../../lib/rng.js";

describe("tokens-and-storage", () => {
  it("XSS exfiltrates localStorage tokens", () => {
    const s = createBrowserStorage();
    s.localStorageSet("t", "secret");
    const loot = s.xssExfiltrate(["t"]);
    expect(loot.localStorage.t).toBe("secret");
  });

  it("httpOnly flag blocks document.cookie access", () => {
    const s = createBrowserStorage();
    s.setCookie({ name: "sid", value: "abc", httpOnly: true });
    s.setCookie({ name: "theme", value: "dark", httpOnly: false });
    expect(s.documentCookie()).toBe("theme=dark");
    expect(httpOnlyBlocksJsAccess(s, "sid")).toBe(true);
  });
});

describe("property: what an injected script can read", () => {
  it("never includes an httpOnly cookie and always includes every readable cookie and stored key", () => {
    for (let seed = 0; seed < 300; seed++) {
      const rng = mulberry32(seed);
      const s = createBrowserStorage();
      const latest = new Map<string, boolean>();
      for (let k = rng.int(0, 12); k > 0; k--) {
        const name = `c${rng.int(0, 5)}`;
        const httpOnly = rng.next() < 0.5;
        s.setCookie({ name, value: `v${k}`, httpOnly });
        latest.set(name, httpOnly);
      }
      const keys = Array.from({ length: rng.int(0, 4) }, (_, i) => `k${i}`);
      for (const key of keys) s.localStorageSet(key, `secret-${key}`);
      const stolen = s.xssExfiltrate([...keys, "missing"]);
      expect(Object.keys(stolen.localStorage).sort()).toEqual([...keys].sort());
      const readable = new Set(stolen.cookies ? stolen.cookies.split("; ").map((p) => p.split("=")[0]) : []);
      for (const [name, httpOnly] of latest) {
        expect(readable.has(name)).toBe(!httpOnly);
        expect(httpOnlyBlocksJsAccess(s, name)).toBe(httpOnly);
      }
    }
  });
});

describe("theftHours", () => {
  it("caps a stolen credential by its remaining life and, when revocable, by detection", () => {
    const xs = [
      { u: 0.5, detectH: 2 },
      { u: 0, detectH: 30 },
    ];
    expect(SCHEMES.map((x) => theftHours(xs, x))).toEqual([
      { signIns: 22, xssH: 18, diskH: 18 },
      { signIns: 1, xssH: 0.2, diskH: 16 },
      { signIns: 1, xssH: 0, diskH: 16 },
      { signIns: 22, xssH: 0, diskH: 5 },
    ]);
  });
});
