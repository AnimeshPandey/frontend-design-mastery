import { describe, expect, it } from "vitest";
import {
  createBrowserStorage,
  httpOnlyBlocksJsAccess,
} from "./tokens-and-storage.js";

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
